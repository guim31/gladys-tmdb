// -----------------------------------------------------------------------------
// The Movie Database (TMDB) API v3, https://developer.themoviedb.org. Free
// for personal use with an API key (v3) or an API Read Access Token (v4, a
// long JWT): the client accepts both, the token in an `Authorization: Bearer`
// header, the key in the `api_key` parameter. Neither is ever logged, and no
// error message carries a URL.
//
// TMDB enforces no daily quota, only a rate limit (about 50 calls per second,
// HTTP 429 beyond): the client spaces its calls by 250 ms anyway and, on a
// 429, waits (Retry-After) and tries again twice. Answers are cached by the
// catalog (src/catalog.js): each title is read again every few hours.
//
// Errors: 401 (invalid key, `status_code` 7) is a TmdbError with `auth: true`,
// 404 (`status_code` 34) is `null`, anything else a TmdbError.
// -----------------------------------------------------------------------------

export const API_BASE = 'https://api.themoviedb.org/3';
const REQUEST_TIMEOUT_MS = 15_000;
export const MIN_SPACING_MS = 250;
const RETRY_429_MS = 10_000;
const MAX_429_RETRIES = 2;
const USER_AGENT = 'gladys-tmdb (+https://github.com/guim31/gladys-tmdb)';

// TMDB's language codes for the languages of Gladys.
export const TMDB_LANGUAGES = { en: 'en-US', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' };

export class TmdbError extends Error {
  constructor(message, { status, auth = false } = {}) {
    super(message);
    this.name = 'TmdbError';
    this.status = status;
    this.auth = auth;
  }
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A v4 read access token (a JWT) rather than a v3 API key. */
export const isBearerToken = (key) => /^eyJ[\w-]*\.[\w-]+\.[\w-]+$/.test(key);

/**
 * @param {object} options
 * @param {() => string} options.getKey the API key or read access token
 * @param {() => string} [options.getLanguage] a Gladys language (en, fr, de, es)
 * @param {Function} [options.fetch] the global fetch by default (tests inject one)
 * @param {(ms: number) => Promise<void>} [options.sleep]
 * @param {() => number} [options.now]
 */
export function createTmdb({
  getKey,
  getLanguage = () => 'en',
  fetch = globalThis.fetch,
  sleep = defaultSleep,
  now = Date.now,
}) {
  let last = -Infinity;
  // One call at a time: the spacing holds even when two users sync at once.
  let queue = Promise.resolve();

  async function call(path, params) {
    const key = String(getKey() ?? '').trim();
    if (!key) {
      throw new TmdbError('No TMDB key configured', { auth: true });
    }
    const query = new URLSearchParams({
      language: TMDB_LANGUAGES[getLanguage()] ?? TMDB_LANGUAGES.en,
      ...params,
    });
    const headers = { accept: 'application/json', 'user-agent': USER_AGENT };
    if (isBearerToken(key)) {
      headers.authorization = `Bearer ${key}`;
    } else {
      query.set('api_key', key);
    }
    for (let attempt = 0; ; attempt += 1) {
      const wait = last + MIN_SPACING_MS - now();
      if (wait > 0) {
        await sleep(wait);
      }
      last = now();
      let response;
      try {
        response = await fetch(`${API_BASE}${path}?${query}`, {
          headers,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (err) {
        // The message of a fetch failure never holds the URL, but its cause
        // might: only the code is kept.
        const reason = err?.cause?.code ?? err?.name ?? 'network error';
        throw new TmdbError(`TMDB unreachable (${reason})`);
      }
      if (response.status === 429 && attempt < MAX_429_RETRIES) {
        const after = Number(response.headers?.get?.('retry-after'));
        await sleep(after > 0 && after <= 60 ? after * 1000 : RETRY_429_MS);
        continue;
      }
      if (response.status === 404) {
        return null;
      }
      if (response.status === 401) {
        throw new TmdbError('TMDB refused the key (HTTP 401)', { status: 401, auth: true });
      }
      if (!response.ok) {
        const reason = response.status === 429 ? ' (rate limited)' : '';
        throw new TmdbError(`TMDB answered HTTP ${response.status}${reason}`, {
          status: response.status,
        });
      }
      try {
        return await response.json();
      } catch {
        throw new TmdbError('TMDB sent something that is not JSON');
      }
    }
  }

  /** GET a path of the API: the parsed JSON, `null` on a 404. */
  function get(path, params = {}) {
    const run = queue.then(
      () => call(path, params),
      () => call(path, params),
    );
    queue = run.catch(() => {});
    return run;
  }

  const results = (body) => (Array.isArray(body?.results) ? body.results : []);

  return {
    get,
    /** Movies matching a title, TMDB's order (20 at most). */
    async searchMovies(query) {
      return results(await get('/search/movie', { query, include_adult: 'false' })).filter(
        (movie) => movie?.id,
      );
    },
    /** TV shows matching a title, TMDB's order (20 at most). */
    async searchShows(query) {
      return results(await get('/search/tv', { query, include_adult: 'false' })).filter(
        (show) => show?.id,
      );
    },
    /** A movie with its release dates in every country, or `null`. */
    movie(id) {
      return get(`/movie/${Number(id)}`, { append_to_response: 'release_dates' });
    },
    /** A TV show, with its next and last episodes, or `null`. */
    tv(id) {
      return get(`/tv/${Number(id)}`);
    },
    /** A season of a show and its episodes. */
    async season(id, number) {
      const season = await get(`/tv/${Number(id)}/season/${Number(number)}`);
      // A season listed by its show cannot vanish: a 404 here is a hiccup,
      // and an empty list would prune its episodes from the calendars.
      if (!Array.isArray(season?.episodes)) {
        throw new TmdbError(`TMDB has no episodes for season ${Number(number)}`, { status: 404 });
      }
      return season;
    },
    /** The first page of the upcoming movies in theaters of a country. */
    async upcoming(region) {
      return results(await get('/movie/upcoming', { region, page: '1' })).filter(
        (movie) => movie?.id,
      );
    },
  };
}
