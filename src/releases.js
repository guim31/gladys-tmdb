// -----------------------------------------------------------------------------
// Pure functions over TMDB answers: a movie or a TV show turned into a small
// plain "title" holding its dated releases, in the time zone of Gladys (TZ).
// The rest of the integration never reads a raw TMDB object.
//
// TMDB dates are days, without a time: every release is a full-day event.
//
// A movie's releases are the ones of the configured country
// (`release_dates`, append_to_response): the theatrical release (type 3,
// else the limited one, type 2) and the digital one (type 4, its note naming
// the platform when TMDB has one). A movie without either date in that
// country falls back on its primary release date, marked as such.
// -----------------------------------------------------------------------------

import { addDays, localTime } from './time.js';

export const SITE = 'https://www.themoviedb.org';
// Status codes of a title (frozen: scene outputs carry their labels).
export const STATUS_CODES = ['dated', 'no_date', 'released', 'ended', 'canceled'];
// Release types (frozen: scene trigger filters and variables carry them).
export const RELEASE_TYPES = ['theatrical', 'digital', 'release', 'episode'];
// Releases kept behind today: the calendar shows the last two weeks.
export const PAST_DAYS = 14;

const pad = (number) => String(number).padStart(2, '0');
const DAY = /^\d{4}-\d{2}-\d{2}/;

/** Lowercase, without accents nor extra blanks: "Le  Bureau" matches "le bureau". */
export function fold(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** A text of TMDB, on one line, at most `max` characters. */
export function plainText(text, max = 600) {
  const flat = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** `S02E10`. */
export function episodeCode(season, number) {
  const s = Number.isInteger(season) ? `S${pad(season)}` : '';
  return Number.isInteger(number) ? `${s}E${pad(number)}` : s;
}

/** `YYYY-MM-DD` of a TMDB date (`2026-12-16` or `2026-12-16T00:00:00.000Z`), or null. */
export function dayOf(value) {
  const match = String(value ?? '').match(DAY);
  return match ? match[0] : null;
}

/** The common fields of a full-day release on `day`. */
function onDay(day) {
  return { day, start: localTime(day, 0), end: localTime(addDays(day, 1), 0) };
}

/** The year of a date, or ''. */
const yearOf = (value) => dayOf(value)?.slice(0, 4) ?? '';

/**
 * The releases of a movie in a country.
 * @param {object} raw `/movie/{id}?append_to_response=release_dates`
 * @param {string} country ISO 3166-1 code
 */
export function movieReleases(raw, country) {
  const entry = (raw?.release_dates?.results ?? []).find((item) => item?.iso_3166_1 === country);
  const dates = (entry?.release_dates ?? [])
    .map((item) => ({ type: item?.type, day: dayOf(item?.release_date), note: item?.note }))
    .filter((item) => item.day)
    .sort((a, b) => a.day.localeCompare(b.day));
  const theatrical = dates.find((item) => item.type === 3) ?? dates.find((item) => item.type === 2);
  const digital = dates.find((item) => item.type === 4);
  const releases = [];
  if (theatrical) {
    releases.push({ type: 'theatrical', day: theatrical.day, note: '' });
  }
  if (digital) {
    releases.push({ type: 'digital', day: digital.day, note: plainText(digital.note, 40) });
  }
  if (releases.length === 0 && dayOf(raw?.release_date)) {
    releases.push({ type: 'release', day: dayOf(raw.release_date), note: '' });
  }
  return releases.map((release) => ({
    id: `movie-${raw.id}-${release.type}`,
    kind: 'movie',
    type: release.type,
    code: '',
    name: '',
    note: release.note,
    ...onDay(release.day),
  }));
}

/** A movie, or null when TMDB sent nothing usable. */
export function normalizeMovie(raw, country) {
  if (!raw?.id) {
    return null;
  }
  const releases = movieReleases(raw, country).sort((a, b) => a.start - b.start);
  return {
    key: `movie:${raw.id}`,
    kind: 'movie',
    id: raw.id,
    title: String(raw.title ?? raw.original_title ?? `#${raw.id}`).trim(),
    year: yearOf(raw.release_date),
    channel: '',
    url: `${SITE}/movie/${raw.id}`,
    overview: plainText(raw.overview),
    status: String(raw.status ?? ''),
    releases,
  };
}

/** An episode, or null when it has no air date yet. */
export function normalizeEpisode(raw, showId) {
  const day = dayOf(raw?.air_date);
  if (!raw?.id || !day) {
    return null;
  }
  const season = Number.isInteger(raw.season_number) ? raw.season_number : null;
  const number = Number.isInteger(raw.episode_number) ? raw.episode_number : null;
  return {
    id: `episode-${raw.id}`,
    kind: 'episode',
    type: 'episode',
    code: episodeCode(season, number),
    season,
    number,
    name: String(raw.name ?? '').trim(),
    note: '',
    overview: plainText(raw.overview),
    url:
      season !== null && number !== null
        ? `${SITE}/tv/${showId}/season/${season}/episode/${number}`
        : `${SITE}/tv/${showId}`,
    ...onDay(day),
  };
}

/**
 * A TV show (`/tv/{id}`) and the episodes of the seasons read, or null.
 * @param {object} raw
 * @param {object[]} [rawEpisodes] episodes of `/tv/{id}/season/{n}`
 */
export function normalizeShow(raw, rawEpisodes = []) {
  if (!raw?.id) {
    return null;
  }
  const next = normalizeEpisode(raw.next_episode_to_air, raw.id);
  const previous = normalizeEpisode(raw.last_episode_to_air, raw.id);
  const byId = new Map();
  for (const episode of [previous, next, ...rawEpisodes.map((e) => normalizeEpisode(e, raw.id))]) {
    if (episode) {
      byId.set(episode.id, episode);
    }
  }
  const networks = (raw.networks ?? []).map((network) => network?.name).filter(Boolean);
  return {
    key: `tv:${raw.id}`,
    kind: 'tv',
    id: raw.id,
    title: String(raw.name ?? raw.original_name ?? `#${raw.id}`).trim(),
    year: yearOf(raw.first_air_date),
    channel: String(networks[0] ?? ''),
    url: `${SITE}/tv/${raw.id}`,
    overview: plainText(raw.overview),
    status: String(raw.status ?? ''),
    next,
    previous,
    releases: [...byId.values()].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id)),
  };
}

/**
 * The season numbers whose episodes the calendar needs: the one of the next
 * episode, and the one of the previous episode when it aired in the last
 * PAST_DAYS. Nothing for a show without a next episode: its last episode is
 * already known.
 */
export function seasonsToRead(raw, today) {
  const next = raw?.next_episode_to_air;
  if (!Number.isInteger(next?.season_number)) {
    return [];
  }
  const seasons = [next.season_number];
  const previous = raw.last_episode_to_air;
  const day = dayOf(previous?.air_date);
  if (
    Number.isInteger(previous?.season_number) &&
    previous.season_number !== next.season_number &&
    day &&
    day >= addDays(today, -PAST_DAYS)
  ) {
    seasons.unshift(previous.season_number);
  }
  return seasons;
}

/** The next release at `now` (one of today included), or null. */
export function nextRelease(releases, now) {
  return releases.find((release) => release.end > now) ?? null;
}

/** The last release before today, or null. */
export function lastRelease(releases, now) {
  let last = null;
  for (const release of releases) {
    if (release.end <= now) {
      last = release;
    }
  }
  return last;
}

/** The status code of a title at `now` (STATUS_CODES). */
export function statusCode(title, now) {
  if (nextRelease(title.releases, now)) {
    return 'dated';
  }
  if (title.status === 'Canceled') {
    return 'canceled';
  }
  if (title.kind === 'tv') {
    return title.status === 'Ended' ? 'ended' : 'no_date';
  }
  return title.status === 'Released' || title.releases.length > 0 ? 'released' : 'no_date';
}
