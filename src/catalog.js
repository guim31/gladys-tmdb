// -----------------------------------------------------------------------------
// The movies and TV shows followed by the household, read from TMDB and kept
// in memory. A title followed by several users is read once, and again after
// REFRESH_MS: one call per movie, two per show (the show, the season of its
// next episode) every 6 hours, far below TMDB's rate limit.
//
// Titles typed by the users are resolved by the TMDB search, first result
// first, and remembered for a week: a resolution never moves on its own from
// one refresh to the next.
// -----------------------------------------------------------------------------

import { localDate } from './time.js';
import {
  dayOf,
  fold,
  nextRelease,
  normalizeMovie,
  normalizeShow,
  seasonsToRead,
} from './releases.js';

export const REFRESH_MS = 6 * 3_600_000;
// A title read during the previous refresh (a sync takes a while) is due at
// this one, not six hours later.
const FRESH_MS = REFRESH_MS - 30 * 60_000;
// A title TMDB answers 404 for, while it was known: dropped at the third
// answer in a row, never on a single one.
const MISSING_LIMIT = 3;
// The gap after the last known episode that makes a new one an announcement.
const BREAK_MS = 14 * 86_400_000;
const SEARCH_TTL_MS = 7 * 86_400_000;
// After a failed reading, a title is not asked again before this delay.
const FAILURE_BACKOFF_MS = 10 * 60_000;
// Popular upcoming movies added to the calendars that ask for them.
export const POPULAR_COUNT = 10;

/** A search result, small: `{ kind, id, title, year }`. */
export function summarize(kind, raw) {
  return {
    kind,
    id: raw.id,
    title: String((kind === 'movie' ? raw.title : raw.name) ?? `#${raw.id}`).trim(),
    year: dayOf(kind === 'movie' ? raw.release_date : raw.first_air_date)?.slice(0, 4) ?? '',
  };
}

export class Catalog {
  /**
   * @param {object} options
   * @param {ReturnType<import('./tmdb.js').createTmdb>} options.client
   * @param {() => number} options.now
   * @param {() => string} options.getCountry
   */
  constructor({ client, now, getCountry }) {
    this.client = client;
    this.now = now;
    this.getCountry = getCountry;
    this.clear();
  }

  /** Forgets everything (the country or the language changed). */
  clear() {
    /** `movie:<id>` / `tv:<id>` → { title, fetchedAt, missing? } */
    this.titles = new Map();
    /** key → time of the last failed reading */
    this.failedAt = new Map();
    /** `<kind>?<folded title>` → { match, others, at } */
    this.searches = new Map();
    /** { country, ids, at } of the upcoming movies */
    this.popularCache = null;
    /** shows that had no next episode and now have one: [{ title, release }] */
    this.announced = [];
    /** TMDB refused the key at the last call that reached it. */
    this.authFailed = false;
  }

  /** Runs a TMDB call, keeping `authFailed` up to date. */
  async ask(fn) {
    try {
      const result = await fn();
      this.authFailed = false;
      return result;
    } catch (err) {
      if (err?.auth) {
        this.authFailed = true;
      }
      throw err;
    }
  }

  /** The top results of a title search, movies then shows (the "Search" action). */
  async search(query, limit = 3) {
    const movies = await this.ask(() => this.client.searchMovies(query));
    const shows = await this.ask(() => this.client.searchShows(query));
    return {
      movies: movies.slice(0, limit).map((raw) => summarize('movie', raw)),
      shows: shows.slice(0, limit).map((raw) => summarize('tv', raw)),
    };
  }

  /**
   * One entry of a user's list resolved to a TMDB id.
   * @returns {Promise<{ kind: string, id: number, others?: object[] } | { notFound: true }>}
   */
  async resolve(entry) {
    if (entry.id) {
      return { kind: entry.kind, id: entry.id };
    }
    const key = `${entry.kind}?${fold(entry.query)}`;
    const cached = this.searches.get(key);
    if (cached && this.now() - cached.at < SEARCH_TTL_MS) {
      return cached.match
        ? { kind: entry.kind, id: cached.match.id, others: cached.others }
        : { notFound: true };
    }
    const raw = await this.ask(() =>
      entry.kind === 'movie'
        ? this.client.searchMovies(entry.query)
        : this.client.searchShows(entry.query),
    );
    const results = raw.map((item) => summarize(entry.kind, item));
    const [match] = results;
    // Titles shared by several movies or shows (remakes, US and UK
    // versions): the users are told, and pick one by its id.
    const others = match
      ? results
          .slice(1)
          .filter((other) => fold(other.title) === fold(match.title))
          .slice(0, 3)
      : [];
    this.searches.set(key, { match: match ?? null, others, at: this.now() });
    return match ? { kind: entry.kind, id: match.id, others } : { notFound: true };
  }

  /**
   * A movie or a show, from the cache when fresh enough.
   * @returns {Promise<object | null>} the title (src/releases.js), null when TMDB
   *   has no such title. Throws when TMDB cannot be read and nothing is cached.
   */
  async load(kind, id, { force = false } = {}) {
    const key = `${kind}:${id}`;
    const cached = this.titles.get(key);
    const now = this.now();
    if (cached && !force && now - cached.fetchedAt < FRESH_MS) {
      return cached.title;
    }
    if (cached && !force && now - (this.failedAt.get(key) ?? -Infinity) < FAILURE_BACKOFF_MS) {
      return cached.title;
    }
    try {
      const title = await this.ask(() =>
        kind === 'movie' ? this.readMovie(id) : this.readShow(id, now),
      );
      if (!title) {
        if (cached && (cached.missing ?? 0) + 1 < MISSING_LIMIT) {
          cached.missing = (cached.missing ?? 0) + 1;
          this.failedAt.set(key, now);
          return cached.title;
        }
        this.titles.delete(key);
        return null;
      }
      if (kind === 'tv' && cached && this.isBack(cached.title, title, now)) {
        this.announced.push({ title, release: title.next });
      }
      this.titles.set(key, { title, fetchedAt: now });
      this.failedAt.delete(key);
      return title;
    } catch (err) {
      this.failedAt.set(key, now);
      // A refused key is said, not hidden behind the cache.
      if (cached && !err?.auth) {
        return cached.title;
      }
      throw err;
    }
  }

  async readMovie(id) {
    return normalizeMovie(await this.client.movie(id), this.getCountry());
  }

  async readShow(id, now) {
    const raw = await this.client.tv(id);
    if (!raw?.id) {
      return null;
    }
    const episodes = [];
    for (const number of seasonsToRead(raw, localDate(now))) {
      episodes.push(...(await this.client.season(id, number)).episodes);
    }
    return normalizeShow(raw, episodes);
  }

  /**
   * A show back on the schedule (a renewal dated, a season announced): it
   * had no next episode at the last reading, or none left and the new one
   * comes after a break. A show dated one episode at a time (TMDB often has
   * no next episode for a few days after one aired) is not announced at
   * every episode.
   */
  isBack(before, after, now) {
    if (!after.next || after.next.end <= now) {
      return false;
    }
    const lastKnown = before.releases.at(-1);
    return (
      !nextRelease(before.releases, now) &&
      (!lastKnown || after.next.start - lastKnown.end >= BREAK_MS)
    );
  }

  /** The ids of the most popular upcoming movies of the country, cached. */
  async popular() {
    const country = this.getCountry();
    const now = this.now();
    const cached = this.popularCache;
    if (cached && cached.country === country && now - cached.at < FRESH_MS) {
      return cached.ids;
    }
    try {
      const today = localDate(now);
      const list = await this.ask(() => this.client.upcoming(country));
      const ids = list
        .filter((movie) => (dayOf(movie.release_date) ?? '') >= today)
        .sort((a, b) => (Number(b.popularity) || 0) - (Number(a.popularity) || 0))
        .slice(0, POPULAR_COUNT)
        .map((movie) => movie.id);
      this.popularCache = { country, ids, at: now };
      return ids;
    } catch (err) {
      if (cached && cached.country === country && !err?.auth) {
        return cached.ids;
      }
      throw err;
    }
  }

  /** The announcements since the last call. */
  takeAnnounced() {
    const list = this.announced;
    this.announced = [];
    return list;
  }

  /** Forgets the titles nobody follows any more. */
  keepOnly(keys) {
    for (const key of this.titles.keys()) {
      if (!keys.has(key)) {
        this.titles.delete(key);
        this.failedAt.delete(key);
      }
    }
  }
}
