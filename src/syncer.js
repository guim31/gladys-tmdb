// -----------------------------------------------------------------------------
// Synchronization: for every user who enabled the integration, one Gladys
// calendar, "Movie and TV releases", filled over a sliding window (two weeks
// back, a year ahead) with the theatrical and digital releases of the movies
// they follow, the episodes of the shows they follow and, when they ask for
// them, the popular upcoming movies of the country. Every publication carries
// the window, so the core prunes what is no longer there (a title removed
// from the list, a release moved).
//
// Identifiers: the calendar is `<user>:releases`, a release
// `<user>:movie-<id>-<type>` or `<user>:episode-<TMDB episode id>`, under the
// integration prefix. Republishing the same window is a no-op upsert.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { MOVIES_KEY, POPULAR_KEY, SHOWS_KEY, languageOf, parseTitleList } from './config.js';
import { TEXT, pick, releaseDetail } from './i18n.js';
import { PAST_DAYS } from './releases.js';
import { addDays, localDate, localTime } from './time.js';

const logger = createLogger({ name: 'sync' });

// The core takes 500 events per request, and a window is one request.
export const MAX_EVENTS = 500;
// Days of the window ahead of today.
export const FUTURE_DAYS = 366;
// TMDB's dark blue.
export const COLOR = '#0d253f';
const MAX_DESCRIPTION = 500;

/** A short reason for the logs, never a secret (the client keeps it out of its errors). */
export const describe = (err) => err?.message ?? String(err);

/**
 * Write limiter: the core accepts 30 calendar writes per minute per
 * integration (429 beyond). Keeps a margin, waits when the minute is full.
 */
export function createLimiter({ now = Date.now, sleep, perMinute = 25 } = {}) {
  const wait = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const stamps = [];
  return async function limit() {
    for (;;) {
      const t = now();
      while (stamps.length > 0 && stamps[0] <= t - 60_000) {
        stamps.shift();
      }
      if (stamps.length < perMinute) {
        stamps.push(t);
        return;
      }
      await wait(stamps[0] + 60_000 - t);
    }
  };
}

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** `Breaking Bad (2008, #1396)` */
export function titleLabel(title) {
  const details = [title.year, `#${title.id}`].filter(Boolean).join(', ');
  return `${title.title} (${details})`;
}

/** The description of a user's calendar: what is followed, what went wrong. */
export function calendarDescription(user, language, country) {
  const text = pick(TEXT, language);
  // The notices first: the list of titles can be long, and the description
  // is cut at 500 characters.
  const lines = [];
  if (user.keyProblem) {
    lines.push(text[user.keyProblem]);
  }
  const followed = user.titles.filter((entry) => !entry.popularOnly);
  if (
    !user.keyProblem &&
    followed.length === 0 &&
    user.notFound.length === 0 &&
    user.unavailable.length === 0 &&
    !user.popular
  ) {
    lines.push(text.none);
  }
  if (user.notFound.length > 0) {
    lines.push(`${text.notFound} ${user.notFound.join(', ')}.`);
  }
  if (user.unavailable.length > 0) {
    lines.push(`${text.unavailable} ${user.unavailable.join(', ')}.`);
  }
  if (user.dropped > 0) {
    lines.push(`${text.tooMany(user.dropped)}.`);
  }
  if (user.truncated > 0) {
    lines.push(`${text.truncated(user.truncated)}.`);
  }
  if (followed.length > 0) {
    lines.push(`${text.following} ${followed.map(({ title }) => titleLabel(title)).join(', ')}.`);
  }
  if (user.popular) {
    lines.push(text.popular(country));
  }
  for (const { title, others } of followed) {
    if (others?.length > 0) {
      const list = others.map((other) => titleLabel(other)).join(', ');
      lines.push(`${text.sameTitle(title.title)} ${list}.`);
    }
  }
  const credit = text.credit;
  return `${truncate(lines.join('\n'), MAX_DESCRIPTION - credit.length - 1)}\n${credit}`;
}

/** The name of a release event: `Severance S02E10 · Cold Harbor`, `Dune · In theaters`. */
export function eventName(title, release, language) {
  if (release.type === 'episode') {
    const name = release.name && release.name !== title.title ? ` · ${release.name}` : '';
    return truncate(`${[title.title, release.code].filter(Boolean).join(' ')}${name}`, 200);
  }
  return truncate(`${title.title} · ${releaseDetail(release, language)}`, 200);
}

export class Syncer {
  /**
   * @param {object} options
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} options.gladys
   * @param {import('./catalog.js').Catalog} options.catalog
   * @param {() => object} options.getConfig normalized admin settings
   * @param {() => number} options.now
   * @param {() => Promise<void>} [options.limit] write limiter
   */
  constructor({ gladys, catalog, getConfig, now, limit }) {
    this.gladys = gladys;
    this.catalog = catalog;
    this.getConfig = getConfig;
    this.now = now;
    this.limit = limit ?? (async () => {});
    /** userSelector → { selector, name, language, titles, notFound, unavailable, shared, sync } */
    this.users = new Map();
    this.ready = false;
    this.running = Promise.resolve();
  }

  /** Runs the synchronizations one after the other. */
  queue(task) {
    const run = this.running.then(task, task);
    this.running = run.catch(() => {});
    return run;
  }

  /** Every enabled user, re-read from the core (the resync contract). */
  syncAll({ force = false } = {}) {
    return this.queue(async () => {
      // "Check" reads each title once, however many users follow it.
      const forced = force ? new Set() : null;
      const accounts = await this.gladys.getCalendarAccounts();
      const calendars = await this.gladys.getCalendars();
      const enabled = new Set(accounts.map((account) => account.user.selector));
      for (const selector of this.users.keys()) {
        if (!enabled.has(selector)) {
          this.users.delete(selector);
        }
      }
      const failures = [];
      for (const account of accounts) {
        const own = calendars.filter((calendar) => calendar.user === account.user.selector);
        try {
          await this.syncAccount(account, own, { forced });
        } catch (err) {
          failures.push(`${account.user.selector}: ${describe(err)}`);
        }
      }
      this.catalog.keepOnly(this.followedKeys());
      this.ready = true;
      if (failures.length > 0) {
        throw new Error(failures.join('; '));
      }
      return accounts.length;
    });
  }

  /** One user, after they enabled, disabled or changed their account. */
  syncUser(selector) {
    return this.queue(async () => {
      const account = (await this.gladys.getCalendarAccounts()).find(
        (entry) => entry.user.selector === selector,
      );
      if (!account) {
        // Disabled: the core already destroyed their calendar.
        this.users.delete(selector);
        this.catalog.keepOnly(this.followedKeys());
        return false;
      }
      await this.syncAccount(account, await this.gladys.getCalendars(selector));
      this.catalog.keepOnly(this.followedKeys());
      return true;
    });
  }

  followedKeys() {
    return new Set(
      [...this.users.values()].flatMap((user) => user.titles.map(({ title }) => title.key)),
    );
  }

  calendarId(selector) {
    return this.gladys.externalId(`${selector}:releases`);
  }

  /** The titles of an account, read from TMDB (or the cache). */
  async readTitles(account, user, forced) {
    const config = account.config ?? {};
    const movies = parseTitleList(config[MOVIES_KEY], 'movie');
    const shows = parseTitleList(config[SHOWS_KEY], 'tv');
    user.dropped = movies.dropped + shows.dropped;
    const seen = new Set();
    const load = async (kind, id) => {
      const key = `${kind}:${id}`;
      const force = forced !== null && !forced.has(key);
      forced?.add(key);
      return this.catalog.load(kind, id, { force });
    };
    for (const entry of [...movies.entries, ...shows.entries]) {
      try {
        const resolved = await this.catalog.resolve(entry);
        const title = resolved.notFound ? null : await load(resolved.kind, resolved.id);
        if (!title) {
          user.notFound.push(entry.raw);
        } else if (!seen.has(title.key)) {
          seen.add(title.key);
          user.titles.push({ title, others: resolved.others ?? [], popularOnly: false });
        }
      } catch (err) {
        if (err?.auth) {
          throw err;
        }
        logger.debug(`${account.user.selector}: "${entry.raw}" not read: ${describe(err)}`);
        user.unavailable.push(entry.raw);
      }
    }
    if (user.popular) {
      try {
        for (const id of await this.catalog.popular()) {
          const title = await load('movie', id);
          if (title && !seen.has(title.key)) {
            seen.add(title.key);
            user.titles.push({ title, others: [], popularOnly: true });
          }
        }
      } catch (err) {
        if (err?.auth) {
          throw err;
        }
        // The followed titles are published anyway, with the popular movies
        // of the previous reading. Without one (a restart), publishing would
        // prune the popular events: the publication waits for the retry.
        logger.debug(`${account.user.selector}: popular movies not read: ${describe(err)}`);
        const previous = this.users.get(account.user.selector);
        if (!previous) {
          user.unavailable.push(pick(TEXT, user.language).popularName);
          return;
        }
        for (const entry of previous.titles) {
          if (entry.popularOnly && !seen.has(entry.title.key)) {
            seen.add(entry.title.key);
            user.titles.push(entry);
          }
        }
      }
    }
  }

  async syncAccount(account, existing, { forced = null } = {}) {
    const { selector } = account.user;
    const config = this.getConfig();
    const language = languageOf(account.user.language, config.language);
    const user = {
      selector,
      name: account.user.first_name || selector,
      language,
      popular: account.config?.[POPULAR_KEY] === true,
      titles: [],
      notFound: [],
      unavailable: [],
      dropped: 0,
      truncated: 0,
      keyProblem: null,
    };
    let keyError = null;
    if (!config.api_key) {
      user.keyProblem = 'noKey';
    } else {
      try {
        await this.readTitles(account, user, forced);
      } catch (err) {
        // TMDB refuses the key: nothing can be read, the events stay.
        user.keyProblem = 'badKey';
        keyError = err;
      }
    }

    const today = localDate(this.now());
    const from = localTime(addDays(today, -PAST_DAYS), 0);
    let to = localTime(addDays(today, FUTURE_DAYS), 0);
    let list = user.titles
      .flatMap(({ title }) =>
        title.releases
          .filter((release) => release.end > from && release.start < to)
          .map((release) => ({ title, release })),
      )
      .sort(
        (a, b) => a.release.start - b.release.start || a.release.id.localeCompare(b.release.id),
      );
    // One request per window, 500 events at most: the latest ones are left
    // out, and the description says how many.
    user.truncated = Math.max(0, list.length - MAX_EVENTS);
    if (user.truncated > 0) {
      list = list.slice(0, MAX_EVENTS);
      to = list[list.length - 1].release.start + 1;
    }

    const calendarId = this.calendarId(selector);
    await this.limit();
    await this.gladys.publishCalendars(selector, [
      {
        external_id: calendarId,
        name: pick(TEXT, language).calendar,
        description: calendarDescription(user, language, config.country),
        color: COLOR,
      },
    ]);
    // Only one calendar per user: anything else under the prefix is a leftover.
    for (const calendar of existing) {
      if (calendar.external_id !== calendarId) {
        await this.limit();
        await this.gladys.deleteCalendar(calendar.external_id);
      }
    }

    const flags = existing.find((calendar) => calendar.external_id === calendarId);
    user.shared = flags?.shared === true;
    user.sync = flags?.sync !== false;
    // A key problem keeps the titles read before (if any) for the scenes.
    if (user.keyProblem) {
      const previous = this.users.get(selector);
      user.titles = previous?.titles ?? [];
    }
    this.users.set(selector, user);

    if (keyError) {
      throw keyError;
    }
    if (user.keyProblem) {
      return;
    }
    // A title TMDB could not give (and never gave): publishing the window
    // without its releases would delete them. The previous content stays
    // until the next try.
    if (user.unavailable.length > 0) {
      throw new Error(`TMDB unreachable for ${user.unavailable.length} title(s)`);
    }
    if (!user.sync) {
      // `sync: false` is the user saying no: the core would answer 403.
      return;
    }
    await this.limit();
    try {
      await this.gladys.publishCalendarEvents(
        calendarId,
        list.map(({ title, release }) => ({
          external_id: this.gladys.externalId(`${selector}:${release.id}`),
          name: eventName(title, release, language),
          start: release.day,
          full_day: true,
          ...(title.channel ? { location: truncate(title.channel, 500) } : {}),
          description: truncate(
            [release.overview || title.overview, pick(TEXT, language).credit]
              .filter(Boolean)
              .join('\n\n'),
            1000,
          ),
          url: release.url ?? title.url,
        })),
        { from: new Date(from).toISOString(), to: new Date(to).toISOString() },
      );
    } catch (err) {
      // Switched off (403) or account disabled (404) since the list was
      // read: the user's notification follows.
      if (err?.status === 403 || err?.status === 404) {
        user.sync = false;
        return;
      }
      throw err;
    }
    logger.debug(
      `${selector}: ${user.titles.length} title(s), ${list.length} release(s) published`,
    );
  }

  /**
   * The titles of the shared calendars: the ones the household sees, the
   * only ones the scenes and the dashboard use (like the core's calendar
   * scenes). A title in several calendars appears once, with the names of
   * the users who follow it; `popular` when nobody follows it by name.
   * @returns {{ title: object, followers: string[], popular: boolean }[]}
   */
  sharedTitles() {
    const byKey = new Map();
    for (const user of this.users.values()) {
      if (!user.shared || !user.sync) {
        continue;
      }
      for (const { title, popularOnly } of user.titles) {
        const entry = byKey.get(title.key) ?? { title, followers: [], popular: true };
        if (!popularOnly) {
          entry.followers.push(user.name);
          entry.popular = false;
        }
        byKey.set(title.key, entry);
      }
    }
    return [...byKey.values()];
  }
}
