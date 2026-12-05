// -----------------------------------------------------------------------------
// Scene triggers and action (manifest `scene_triggers` / `scene_actions`).
//
// The core already offers "an event is coming" on any shared calendar, which
// the releases calendars feed. What the integration adds, with the title, the
// kind of release and the platform as variables, and filters by kind:
//
//   - trigger `release_today`: a movie comes out today (in theaters or in
//     digital) or a show airs an episode today, fired in the morning
//     (MORNING_MINUTES, TMDB dates have no time);
//   - trigger `new_episode`: a followed show that had no next episode gets
//     one (a new season dated, a show back from a break);
//   - action `next_release`: the next release of a title (or of all of
//     them), the days left, the number of releases in the next seven days
//     and the status of the title. `found`, `days_left` and `this_week` are
//     numbers: the core's "condition on variables" compares strictly.
//
// Like the core's calendar scenes, only SHARED calendars are involved: a
// scene is household business, a private calendar stays private.
// -----------------------------------------------------------------------------

import { KIND_TEXT, STATUS_TEXT, formatDay, pick, releaseDetail } from './i18n.js';
import { fold, lastRelease, nextRelease, statusCode } from './releases.js';
import { addDays, daysBetween, localDate, localTime } from './time.js';

export const TRIGGERS = {
  RELEASE_TODAY: 'release_today',
  NEW_EPISODE: 'new_episode',
};
export const SCENE_TRIGGER_KEYS = Object.values(TRIGGERS);
export const KINDS = ['movie', 'tv'];
export const ORIGINS = ['followed', 'popular'];
// "This morning": 09:00 local.
export const MORNING_MINUTES = 9 * 60;
// A moment is reported within this delay of its time, never later: a restart
// hours later fires nothing.
export const FRESH_MS = 5 * 60_000;
// "This week": today and the six days after.
export const WEEK_DAYS = 7;

/** Whole days from today to the day of a release (0 today). */
export const daysUntil = (release, now) => daysBetween(localDate(now), release.day);

/** The variables shared by the triggers. */
function releaseData(title, release, language) {
  return {
    title: title.title,
    kind: title.kind,
    kind_label: pick(KIND_TEXT, language)[title.kind],
    detail: releaseDetail(release, language),
    episode: release.name ?? '',
    channel: title.channel,
    date: formatDay(release, language),
  };
}

/**
 * Watches the releases of the shared titles and reports the ones of the day
 * at MORNING_MINUTES. Each release fires once.
 */
export class ReleaseWatcher {
  constructor() {
    /** release id → time of the moment */
    this.fired = new Map();
  }

  /**
   * @param {ReturnType<import('./syncer.js').Syncer['sharedTitles']>} titles
   * @returns {{ key: string, data: object }[]}
   */
  look(titles, language, now) {
    const events = [];
    const today = localDate(now);
    const at = localTime(today, MORNING_MINUTES);
    if (at <= now && now - at <= FRESH_MS) {
      for (const { title, followers, popular } of titles) {
        for (const release of title.releases) {
          if (release.day !== today || this.fired.has(release.id)) {
            continue;
          }
          this.fired.set(release.id, at);
          events.push({
            key: TRIGGERS.RELEASE_TODAY,
            data: {
              ...releaseData(title, release, language),
              origin: popular ? 'popular' : 'followed',
              users: followers.join(', '),
            },
          });
        }
      }
    }
    for (const [key, time] of this.fired) {
      if (now - time > 2 * 86_400_000) {
        this.fired.delete(key);
      }
    }
    return events;
  }
}

/** The scene event of a show back on the schedule. */
export function newEpisodeEvent(title, release, followers, language, now) {
  return {
    key: TRIGGERS.NEW_EPISODE,
    data: {
      ...releaseData(title, release, language),
      days_left: daysUntil(release, now),
      users: followers.join(', '),
    },
  };
}

/** The shared title a scene asks for: same title, else a title starting with it. */
export function findTitle(entries, wanted) {
  const folded = fold(wanted);
  return (
    entries.find((entry) => fold(entry.title.title) === folded) ??
    entries.find((entry) => fold(entry.title.title).startsWith(folded))
  );
}

/** Releases of the next WEEK_DAYS days (today included) among some titles. */
export function releasesThisWeek(entries, now) {
  const end = addDays(localDate(now), WEEK_DAYS);
  return entries.reduce(
    (count, { title }) =>
      count + title.releases.filter((release) => release.end > now && release.day < end).length,
    0,
  );
}

/** Where a title stands at `now`, for the `next_release` action and the widget. */
export function titleStatus({ title }, language, now) {
  const next = nextRelease(title.releases, now);
  const code = statusCode(title, now);
  return {
    title: title.title,
    kind: pick(KIND_TEXT, language)[title.kind],
    detail: next ? releaseDetail(next, language) : '',
    episode: next?.name ?? '',
    date: next ? formatDay(next, language) : '',
    days_left: next ? Math.max(0, daysUntil(next, now)) : -1,
    status: pick(STATUS_TEXT, language)[code],
    statusCode: code,
    next,
    last: lastRelease(title.releases, now),
  };
}

const EMPTY = {
  found: 0,
  title: '',
  kind: '',
  detail: '',
  episode: '',
  date: '',
  days_left: -1,
  status: '',
  this_week: 0,
};

export const SCENE_ACTIONS = {
  /**
   * @param {{ syncer: import('./syncer.js').Syncer, config: object, now: number }} context
   * @param {{ title?: string, kind?: string }} fields
   */
  async next_release({ syncer, config, now }, fields = {}) {
    let entries = syncer.sharedTitles();
    if (KINDS.includes(fields.kind)) {
      entries = entries.filter((entry) => entry.title.kind === fields.kind);
    }
    let entry;
    if (fold(fields.title)) {
      entry = findTitle(entries, fields.title);
    } else {
      // No title named: the soonest release of all.
      entry = entries
        .map((candidate) => ({ candidate, next: nextRelease(candidate.title.releases, now) }))
        .filter(({ next }) => next)
        .sort((a, b) => a.next.start - b.next.start)[0]?.candidate;
    }
    if (!entry) {
      // A title named and not found counts nothing; no title at all, everything.
      return { ...EMPTY, this_week: fold(fields.title) ? 0 : releasesThisWeek(entries, now) };
    }
    const thisWeek = releasesThisWeek(fold(fields.title) ? [entry] : entries, now);
    const status = titleStatus(entry, config.language, now);
    return {
      found: 1,
      title: status.title,
      kind: status.kind,
      detail: status.detail,
      episode: status.episode,
      date: status.date,
      days_left: status.days_left,
      status: status.status,
      this_week: thisWeek,
    };
  },
};
