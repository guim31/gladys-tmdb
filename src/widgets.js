// -----------------------------------------------------------------------------
// Dashboard widget "Upcoming releases": the number of releases this week, the
// coming releases of the shared calendars, then where each followed title
// stands. Shared calendars only: a dashboard is seen by the whole household.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { TEXT, formatDay, pick, relativeDay, releaseDetail } from './i18n.js';
import { KINDS, daysUntil, releasesThisWeek, titleStatus } from './scenes.js';

export const RELEASES_WIDGET = 'upcoming_releases';
export const WIDGET_DAYS = ['7', '14', '31'];
export const WIDGET_KINDS = ['all', ...KINDS];
const MAX_ITEMS = 8;
const MAX_ROWS = 10;

const truncate = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/**
 * The widget content.
 * @param {import('./syncer.js').Syncer} syncer
 * @param {{ settings?: object, language?: string, now: number }} request
 */
export function releasesContent(syncer, { settings = {}, language = 'en', now }) {
  const text = pick(TEXT, language);
  if (!syncer.ready) {
    return {
      ttl_seconds: 30,
      components: [{ type: 'text', variant: 'caption', text: text.loading }],
    };
  }
  const kind = KINDS.includes(settings.kind) ? settings.kind : null;
  const entries = syncer
    .sharedTitles()
    .filter((entry) => !kind || entry.title.kind === kind)
    .filter((entry) => settings.show_popular !== false || !entry.popular);
  if (entries.length === 0) {
    return {
      ttl_seconds: 300,
      components: [{ type: 'text', variant: 'body', text: text.noShared }],
    };
  }

  const components = [];
  if (settings.show_count !== false) {
    components.push({
      type: 'value',
      label: text.thisWeek,
      value: releasesThisWeek(entries, now),
      icon: 'film',
    });
  }
  const days = Number(WIDGET_DAYS.includes(String(settings.days)) ? settings.days : '14');
  const items = entries
    .flatMap(({ title }) =>
      title.releases
        .filter((release) => release.end > now && daysUntil(release, now) < days)
        .map((release) => ({ title, release })),
    )
    .sort((a, b) => a.release.start - b.release.start)
    .slice(0, MAX_ITEMS);
  if (items.length === 0) {
    components.push({ type: 'text', variant: 'caption', text: text.nothing });
  } else {
    components.push({
      type: 'card-list',
      display: 'list',
      items: items.map(({ title, release }) => {
        const left = daysUntil(release, now);
        return {
          title: truncate(title.title, 60),
          subtitle: truncate(
            [releaseDetail(release, language), formatDay(release, language), title.channel]
              .filter(Boolean)
              .join(' · '),
            60,
          ),
          ...(release.overview || title.overview
            ? { description: truncate(release.overview || title.overview, 2000) }
            : {}),
          links: [{ url: release.url ?? title.url, label: 'TMDB' }],
          ...(left <= 1
            ? {
                badge: {
                  text: relativeDay(left, language),
                  color: left <= 0 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.INFO,
                },
              }
            : {}),
        };
      }),
    });
  }

  if (settings.show_status !== false) {
    const rows = entries
      .filter((entry) => !entry.popular)
      .map((entry) => titleStatus(entry, language, now))
      .sort((a, b) => (a.next?.start ?? Infinity) - (b.next?.start ?? Infinity))
      .slice(0, MAX_ROWS);
    if (rows.length > 0) {
      components.push({
        type: 'status',
        items: rows.map((status) => ({
          label: truncate(status.title, 40),
          value: truncate(
            status.next ? relativeDay(status.days_left, language) : status.status,
            40,
          ),
          icon: status.next
            ? 'calendar'
            : ['released', 'ended'].includes(status.statusCode)
              ? 'check-circle'
              : 'clock',
          color: status.next
            ? status.days_left <= 1
              ? WIDGET_COLORS.SUCCESS
              : WIDGET_COLORS.INFO
            : WIDGET_COLORS.NEUTRAL,
        })),
      });
    }
  }
  return { ttl_seconds: 900, components };
}
