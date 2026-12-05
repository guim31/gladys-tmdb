// -----------------------------------------------------------------------------
// Settings. The admin `config_schema` holds what applies to everyone (the TMDB
// key, the country of the release dates, the language of TMDB titles and of
// the scene texts); each user's `account_schema` holds the movies and the TV
// shows they follow, and whether they want the popular upcoming movies.
// Defaults mirror the manifest (test/manifest.test.js).
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];
// A user follows this many movies, and this many shows, at most: the rest of
// a list is ignored (and said so in the description of their calendar).
export const MAX_TITLES = 25;
export const MOVIES_KEY = 'movies';
export const SHOWS_KEY = 'shows';
export const POPULAR_KEY = 'popular';

export const DEFAULT_CONFIG = {
  api_key: '',
  country: 'FR',
  language: 'fr',
};

/** The admin settings, with defaults for anything missing or unknown. */
export function normalizeConfig(raw = {}) {
  const config = { ...DEFAULT_CONFIG };
  if (typeof raw?.api_key === 'string') {
    config.api_key = raw.api_key.trim();
  }
  const country = String(raw?.country ?? '')
    .trim()
    .toUpperCase();
  if (/^[A-Z]{2}$/.test(country)) {
    config.country = country;
  }
  if (LANGUAGES.includes(raw?.language)) {
    config.language = raw.language;
  }
  return config;
}

/** A supported language, else the fallback. */
export function languageOf(value, fallback = DEFAULT_CONFIG.language) {
  const short = String(value ?? '')
    .slice(0, 2)
    .toLowerCase();
  return LANGUAGES.includes(short) ? short : fallback;
}

/**
 * The titles of one list of a user's account: titles, TMDB ids (`603`,
 * `#603`) or TMDB addresses (`themoviedb.org/movie/603-the-matrix`),
 * separated by commas, semicolons or lines. Duplicates are dropped. An
 * address of the other kind (a TV show in the movie list) is kept with its
 * own kind: users paste what they find.
 * @param {string} text
 * @param {'movie' | 'tv'} kind the kind of the list
 * @returns {{ entries: ({ kind: string, id: number, raw: string } | { kind: string, query: string, raw: string })[], dropped: number }}
 */
export function parseTitleList(text, kind) {
  const seen = new Set();
  const entries = [];
  for (const part of String(text ?? '').split(/[,;\n]/)) {
    const raw = part.trim();
    if (!raw) {
      continue;
    }
    const byUrl = raw.match(/themoviedb\.org\/(?:[a-z-]+\/)?(movie|tv)\/(\d{1,9})/i);
    const byId = raw.match(/^#?(\d{1,9})$/);
    let entry;
    if (byUrl) {
      entry = { kind: byUrl[1].toLowerCase(), id: Number(byUrl[2]), raw };
    } else if (byId) {
      entry = { kind, id: Number(byId[1]), raw };
    } else {
      entry = { kind, query: raw.replace(/\s+/g, ' ').slice(0, 100), raw };
    }
    const key = entry.id
      ? `${entry.kind}:${entry.id}`
      : `${entry.kind}?${entry.query.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      entries.push(entry);
    }
  }
  return {
    entries: entries.slice(0, MAX_TITLES),
    dropped: Math.max(0, entries.length - MAX_TITLES),
  };
}
