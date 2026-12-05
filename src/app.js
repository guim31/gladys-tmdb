// -----------------------------------------------------------------------------
// Wiring between the Gladys SDK and the releases: the handlers, the refresh of
// TMDB every few hours, the daily slide of the window, the morning watcher of
// the releases of the day and the connection status (the TMDB key). Takes the
// SDK client as a parameter so the tests drive it with the SDK's fake Gladys
// and a replayed TMDB.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { Catalog, REFRESH_MS } from './catalog.js';
import { normalizeConfig } from './config.js';
import { ActionFailure, KIND_TEXT, TEXT, allLanguages, pick } from './i18n.js';
import { ReleaseWatcher, SCENE_ACTIONS, newEpisodeEvent } from './scenes.js';
import { Syncer, createLimiter, describe, titleLabel } from './syncer.js';
import { addDays, localDate, localTime } from './time.js';
import { createTmdb } from './tmdb.js';
import { RELEASES_WIDGET, releasesContent } from './widgets.js';

const logger = createLogger({ name: 'app' });

export const CHECK_ACTION = 'check';
export const SEARCH_ACTION = 'search';
// The watcher looks every 30 s: a scene fires within half a minute.
export const TICK_MS = 30_000;
// The window slides once a day, a few minutes after local midnight.
const DAILY_AT_MINUTES = 5;
// A failed synchronization (TMDB or the core unreachable, a 429) is
// retried after a minute, then twice as late each time, up to an hour.
const RETRY_MIN_MS = 60_000;
const RETRY_MAX_MS = 60 * 60_000;

const fail = (key, ...args) =>
  new ActionFailure(
    allLanguages((language) => {
      const text = pick(TEXT, language)[key];
      return typeof text === 'function' ? text(...args) : text;
    }),
  );

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {object} [deps] test seams
 * @param {() => number} [deps.now]
 * @param {boolean} [deps.timers] false: no timers (tests drive `tick()` and `refresh()`)
 * @param {(ms: number) => Promise<void>} [deps.sleep] for the limiters
 * @param {Function} [deps.fetch] for the TMDB client
 */
export function registerHandlers(gladys, deps = {}) {
  const now = deps.now ?? Date.now;
  const useTimers = deps.timers !== false;
  let config = normalizeConfig();
  let tickTimer = null;
  let dailyTimer = null;
  let refreshTimer = null;
  let stopped = false;
  let pending = Promise.resolve();
  let failing = false;
  let retryTimer = null;
  let retryMs = RETRY_MIN_MS;
  // The connection status last sent: `ok`, `noKey`, `badKey` (null: none yet).
  let status = null;

  const client = createTmdb({
    getKey: () => config.api_key,
    getLanguage: () => config.language,
    fetch: deps.fetch,
    sleep: deps.sleep,
    now,
  });
  const catalog = new Catalog({ client, now, getCountry: () => config.country });
  const syncer = new Syncer({
    gladys,
    catalog,
    getConfig: () => config,
    now,
    limit: createLimiter({ now, sleep: deps.sleep }),
  });
  const watcher = new ReleaseWatcher();

  const refreshWidget = () => gladys.requestWidgetRefresh(RELEASES_WIDGET);

  /** The badge of the Configuration screen: the key missing, refused, or fine. */
  async function updateStatus() {
    let next = 'ok';
    if (!config.api_key) {
      next = 'noKey';
    } else if (catalog.authFailed) {
      next = 'badKey';
    }
    if (next === status) {
      return;
    }
    try {
      if (next === 'ok') {
        await gladys.setConnectionStatus(true);
      } else {
        await gladys.setConnectionStatus(
          false,
          allLanguages((language) => pick(TEXT, language)[next]),
        );
        logger.warn(next === 'noKey' ? 'No TMDB key configured' : 'TMDB refuses the key');
      }
      if (next === 'ok' && status !== null) {
        logger.info('TMDB accepts the key again');
      }
      status = next;
    } catch (err) {
      logger.debug(`Connection status not sent: ${describe(err)}`);
    }
  }

  async function publishAnnouncements() {
    const shared = new Map(syncer.sharedTitles().map((entry) => [entry.title.key, entry]));
    for (const { title, release } of catalog.takeAnnounced()) {
      const entry = shared.get(title.key);
      if (!entry || entry.followers.length === 0) {
        continue;
      }
      const event = newEpisodeEvent(title, release, entry.followers, config.language, now());
      try {
        await gladys.publishSceneEvent(event.key, event.data);
        logger.info(`New episode announced for ${title.title}`);
      } catch (err) {
        logger.warn(`Scene trigger ${event.key} not sent: ${describe(err)}`);
      }
    }
  }

  // A synchronization failing again and again: one line, not one per try.
  // Only a full synchronization ends a failure: one user's success says
  // nothing of the others, whose retry stays scheduled.
  async function run(label, fn, { full = true } = {}) {
    try {
      const result = await fn();
      if (full) {
        if (failing) {
          failing = false;
          logger.info('Synchronization works again');
        }
        clearTimeout(retryTimer);
        retryTimer = null;
        retryMs = RETRY_MIN_MS;
      }
      return result;
    } catch (err) {
      if (!failing) {
        failing = true;
        logger.error(`${label} failed: ${describe(err)}`);
      } else {
        logger.debug(`${label} failed again: ${describe(err)}`);
      }
      scheduleRetry();
      return undefined;
    } finally {
      await updateStatus();
      await publishAnnouncements();
      refreshWidget();
    }
  }

  // Every user is re-read on a retry: whatever failed is redone.
  function scheduleRetry() {
    if (!useTimers || stopped || retryTimer) {
      return;
    }
    retryTimer = setTimeout(async () => {
      retryTimer = null;
      if (gladys.connected !== false) {
        await run('Synchronization', () => syncer.syncAll());
      }
    }, retryMs);
    retryTimer.unref?.();
    retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
  }

  async function tick() {
    if (!syncer.ready) {
      return 0;
    }
    const events = watcher.look(syncer.sharedTitles(), config.language, now());
    for (const event of events) {
      try {
        await gladys.publishSceneEvent(event.key, event.data);
      } catch (err) {
        logger.warn(`Scene trigger ${event.key} not sent: ${describe(err)}`);
      }
    }
    if (events.length > 0) {
      logger.debug(`${events.length} release(s) of the day sent to the scenes`);
    }
    return events.length;
  }

  function scheduleDaily() {
    clearTimeout(dailyTimer);
    if (!useTimers || stopped) {
      return;
    }
    const next = localTime(addDays(localDate(now()), 1), DAILY_AT_MINUTES);
    dailyTimer = setTimeout(
      async () => {
        if (gladys.connected !== false) {
          await run('Daily slide', () => syncer.syncAll());
        }
        scheduleDaily();
      },
      Math.max(60_000, next - now()),
    );
    dailyTimer.unref?.();
  }

  function startTimers() {
    clearInterval(tickTimer);
    clearInterval(refreshTimer);
    if (!useTimers || stopped) {
      return;
    }
    tickTimer = setInterval(() => {
      tick().catch((err) => logger.warn(`Release check failed: ${describe(err)}`));
    }, TICK_MS);
    tickTimer.unref?.();
    // The catalog reads again the titles older than REFRESH_MS.
    refreshTimer = setInterval(() => {
      pending = run('Refresh', () => syncer.syncAll());
    }, REFRESH_MS);
    refreshTimer.unref?.();
  }

  gladys.on('connected', async () => {
    try {
      config = normalizeConfig(await gladys.getConfig());
    } catch (err) {
      logger.error(`Could not read the configuration: ${describe(err)}`);
    }
    // The resync contract of the calendar type: an account enabled or a
    // calendar switched back on while disconnected is only known by
    // re-reading everything.
    status = null;
    pending = run('Synchronization', () => syncer.syncAll()).then(() => tick());
    scheduleDaily();
    startTimers();
  });

  gladys.on('disconnected', () => {
    clearTimeout(retryTimer);
    retryTimer = null;
    clearTimeout(dailyTimer);
    clearInterval(tickTimer);
    clearInterval(refreshTimer);
  });

  gladys.onConfigUpdated(async (newConfig) => {
    const previous = config;
    config = normalizeConfig(newConfig);
    logger.info('Configuration updated');
    const changed = ['api_key', 'country', 'language'].some((key) => previous[key] !== config[key]);
    if (changed) {
      // Titles and release dates depend on the language and the country,
      // and a new key is only proven by calling TMDB with it.
      // Cleared in the queue: a synchronization in progress finishes first.
      pending = pending
        .then(() => syncer.queue(async () => catalog.clear()))
        .then(() => run('Synchronization', () => syncer.syncAll()));
    }
  });

  gladys.onCalendarAccountUpdated(async (userSelector) => {
    logger.info(`Titles of ${userSelector} updated`);
    pending = run('Synchronization', () => syncer.syncUser(userSelector), { full: false }).then(
      () => tick(),
    );
  });

  gladys.onAction(CHECK_ACTION, async () => {
    logger.info('Action "check": reading TMDB again');
    if (!config.api_key) {
      throw fail('noKey');
    }
    try {
      await syncer.syncAll({ force: true });
    } catch (err) {
      logger.warn(`Check failed: ${describe(err)}`);
      throw fail(catalog.authFailed ? 'badKey' : 'checkFailed');
    } finally {
      await updateStatus();
      await publishAnnouncements();
      refreshWidget();
    }
    const titles = new Map();
    for (const user of syncer.users.values()) {
      for (const { title } of user.titles) {
        titles.set(title.key, title);
      }
    }
    const upcoming = [...titles.values()].reduce(
      (count, title) => count + title.releases.filter((release) => release.end > now()).length,
      0,
    );
    return allLanguages((language) => pick(TEXT, language).check(titles.size, upcoming));
  });

  gladys.onAction(SEARCH_ACTION, async (fields = {}) => {
    const query = String(fields.query ?? '')
      .trim()
      .slice(0, 100);
    if (!query) {
      throw fail('searchMissing');
    }
    if (!config.api_key) {
      throw fail('noKey');
    }
    logger.info('Action "search"');
    let results;
    try {
      results = await catalog.search(query, 2);
    } catch (err) {
      logger.warn(`Search failed: ${describe(err)}`);
      await updateStatus();
      throw fail(catalog.authFailed ? 'badKey' : 'checkFailed');
    }
    await updateStatus();
    if (results.movies.length === 0 && results.shows.length === 0) {
      throw fail('searchEmpty', query);
    }
    return allLanguages((language) => {
      const kinds = pick(KIND_TEXT, language);
      const list = [...results.movies, ...results.shows]
        .map((title) => `${kinds[title.kind]} ${titleLabel(title)}`)
        .join(' · ');
      const text = pick(TEXT, language).searchFound(list);
      return text.length > 200 ? `${text.slice(0, 199)}…` : text;
    });
  });

  gladys.onSceneAction('next_release', (fields) =>
    SCENE_ACTIONS.next_release({ syncer, config, now: now() }, fields),
  );

  gladys.onWidgetGet(RELEASES_WIDGET, async ({ settings, language }) =>
    releasesContent(syncer, { settings, language, now: now() }),
  );

  return {
    syncer,
    catalog,
    tick,
    /** A refresh, as the timer does it (tests). */
    refresh: () => (pending = run('Refresh', () => syncer.syncAll())),
    /** Resolves once the synchronization in progress is over (tests). */
    idle: async () => {
      await pending;
      await syncer.running;
    },
    async stop() {
      stopped = true;
      clearTimeout(retryTimer);
      clearTimeout(dailyTimer);
      clearInterval(tickTimer);
      clearInterval(refreshTimer);
    },
  };
}
