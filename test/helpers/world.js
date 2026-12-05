// -----------------------------------------------------------------------------
// A test world: the SDK's fake Gladys (which checks the calendar contract like
// the core: enabled users, `sync: false` → 403, window overlap, prune), a
// fake TMDB serving the answers of test/fixtures, a settable clock and no
// timers. Times are read in Europe/Paris, the TZ the supervisor injects for a
// French instance.
//
// The fixtures are the example answers of TMDB's official API reference
// (developer.themoviedb.org, OpenAPI document), field for field, with their
// ids, titles and dates moved around 5 December 2026 for the upcoming ones.
// The fake answers 401 with TMDB's error body to a wrong key, 404 with its
// body to an unknown path, and can answer 429.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';

process.env.TZ = 'Europe/Paris';

// Saturday 5 December 2026, 11:00 in Paris.
export const NOW = Date.parse('2026-12-05T10:00:00.000Z');
export const KEY = '0123456789abcdef0123456789abcdef';

export const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'));

const json = (status, body, headers = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: new Map(Object.entries(headers)),
  json: async () => structuredClone(body),
});

/**
 * TMDB from the fixtures: `routes` maps a path (without `/3` and the query)
 * to a body, a status number or a function returning either. Searches are
 * keyed `/search/movie?<query>`. `fail: true` makes every call throw, like a
 * network down.
 */
export function fakeTmdb(extra = {}) {
  const routes = {
    '/movie/11': fixture('movie-11'),
    // The first match of the documented "Fight Club" search: released long ago.
    '/movie/550': {
      ...fixture('movie-11'),
      id: 550,
      title: 'Fight Club',
      release_date: '1999-10-15',
    },
    '/movie/900001': fixture('movie-900001'),
    '/movie/900002': fixture('movie-900002'),
    '/movie/900003': fixture('movie-900003'),
    '/movie/900004': fixture('movie-900004'),
    '/movie/upcoming': fixture('upcoming-fr'),
    '/tv/1399': fixture('tv-1399'),
    '/tv/900100': fixture('tv-900100'),
    '/tv/900100/season/2': fixture('tv-900100-season-2'),
    '/tv/900200': fixture('tv-900200'),
    '/search/movie?fight club': fixture('search-movie-fight-club'),
    '/search/tv?breaking bad': fixture('search-tv-breaking-bad'),
    ...extra,
  };
  const api = {
    calls: [],
    requests: [],
    fail: false,
    routes,
    async fetch(url, init = {}) {
      const parsed = new URL(url);
      api.requests.push({ url: parsed, headers: init.headers ?? {} });
      if (api.fail) {
        throw new TypeError('fetch failed', { cause: { code: 'EAI_AGAIN' } });
      }
      const key = parsed.searchParams.get('api_key');
      const bearer = init.headers?.authorization;
      if (api.revoked || (key !== KEY && bearer !== `Bearer ${api.token}`)) {
        return json(401, {
          status_code: 7,
          status_message: 'Invalid API key: You must be granted a valid key.',
          success: false,
        });
      }
      let path = parsed.pathname.replace(/^\/3/, '');
      if (path.startsWith('/search/')) {
        path = `${path}?${parsed.searchParams.get('query').toLowerCase()}`;
      }
      api.calls.push(path);
      let body = Object.hasOwn(routes, path)
        ? routes[path]
        : path.startsWith('/search/')
          ? { page: 1, results: [], total_pages: 1, total_results: 0 }
          : 404;
      if (typeof body === 'function') {
        body = body();
      }
      if (body === 404) {
        return json(404, {
          status_code: 34,
          status_message: 'The resource you requested could not be found.',
          success: false,
        });
      }
      if (body === 429) {
        return json(
          429,
          { status_code: 25, status_message: 'Your request count is over the allowed limit.' },
          { 'retry-after': '2' },
        );
      }
      if (typeof body === 'number') {
        return json(body, {});
      }
      return json(200, body);
    },
  };
  // A v4 read access token (a JWT shape, not a real one).
  api.token = 'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJ0ZXN0In0.c2lnbmF0dXJl';
  return api;
}

export function account(
  selector,
  { movies = '', shows = '', popular = false } = {},
  language = 'fr',
) {
  const firstName = selector[0].toUpperCase() + selector.slice(1);
  return {
    user: { selector, first_name: firstName, language },
    config: { movies, shows, popular },
  };
}

/**
 * @param {object} [options]
 * @param {object[]} [options.accounts] calendar accounts
 * @param {object} [options.config] admin config (the key by default)
 * @param {object[]} [options.calendars] calendars already in Gladys
 * @param {number} [options.now]
 * @param {ReturnType<typeof fakeTmdb>} [options.api]
 */
export async function createWorld(options = {}) {
  const clock = { now: options.now ?? NOW };
  const api = options.api ?? fakeTmdb();
  const gladys = createFakeGladys({
    config: options.config ?? { api_key: KEY },
    calendarAccounts: options.accounts ?? [],
    calendars: options.calendars ?? [],
    logger: options.logger,
  });
  const app = registerHandlers(gladys, {
    now: () => clock.now,
    sleep: async () => {},
    fetch: api.fetch,
    timers: false,
  });
  await gladys.connect();
  await app.idle();
  return {
    gladys,
    fake: gladys.fake,
    app,
    api,
    clock,
    calendarOf(selector) {
      return gladys.fake.calendars.find((calendar) => calendar.user === selector);
    },
    eventsOf(selector) {
      const calendar = gladys.fake.calendars.find((entry) => entry.user === selector);
      return gladys.fake.calendarEvents
        .filter((event) => event.calendar_external_id === calendar?.external_id)
        .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
    },
    /** The user shares their calendar (the toggle of "My calendars"). */
    async share(selector, shared = true) {
      const calendar = gladys.fake.calendars.find((entry) => entry.user === selector);
      calendar.shared = shared;
      await gladys.fake.calendarAccountUpdated(selector);
      await app.idle();
    },
    async editAccount(selector, config) {
      const entry = gladys.fake.calendarAccounts.find((a) => a.user.selector === selector);
      entry.config = { ...entry.config, ...config };
      await gladys.fake.calendarAccountUpdated(selector);
      await app.idle();
    },
  };
}
