// -----------------------------------------------------------------------------
// Scene triggers, the scene action, the actions and the widget, on the shared
// calendars. Clock: Saturday 5 December 2026 in Paris; Aurores boréales
// S02E03 airs Tuesday 8 December, Le Long Hiver comes out on 16 December.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { account, createWorld, fakeTmdb, fixture } from './helpers/world.js';
import { TRIGGERS } from '../src/scenes.js';
import { RELEASES_WIDGET } from '../src/widgets.js';

async function sharedWorld(options = {}) {
  const world = await createWorld({
    accounts: [
      account('alice', { movies: '#900001, #900002', shows: '#900100, #1399', popular: true }),
    ],
    ...options,
  });
  await world.share('alice');
  return world;
}

const at = (iso) => Date.parse(iso);

test('"release today" fires at 09:00, once per release', async () => {
  const world = await sharedWorld();
  world.clock.now = at('2026-12-08T07:59:00Z');
  assert.equal(await world.app.tick(), 0, 'not before 09:00');
  world.clock.now = at('2026-12-08T08:00:20Z');
  assert.equal(await world.app.tick(), 1);
  world.clock.now = at('2026-12-08T08:01:00Z');
  assert.equal(await world.app.tick(), 0, 'once');
  assert.deepEqual(world.fake.sceneEvents[0], {
    key: TRIGGERS.RELEASE_TODAY,
    data: {
      title: 'Aurores boréales',
      kind: 'tv',
      kind_label: 'Série',
      detail: 'S02E03',
      episode: 'Épisode 3',
      channel: 'Apple TV+',
      date: 'mar. 8 déc.',
      origin: 'followed',
      users: 'Alice',
    },
  });
  world.clock.now = at('2026-12-09T08:00:10Z');
  await world.app.tick();
  assert.deepEqual(world.fake.sceneEvents[1].data, {
    title: 'Les Phares',
    kind: 'movie',
    kind_label: 'Film',
    detail: 'Au cinéma',
    episode: '',
    channel: '',
    date: 'mer. 9 déc.',
    origin: 'popular',
    users: '',
  });
});

test('a restart after the moment fires nothing, a private calendar neither', async () => {
  const late = await sharedWorld({ now: at('2026-12-08T08:20:00Z') });
  assert.equal(await late.app.tick(), 0);
  const world = await createWorld({ accounts: [account('alice', { shows: '#900100' })] });
  world.clock.now = at('2026-12-08T08:00:10Z');
  assert.equal(await world.app.tick(), 0, 'not shared');
});

test('"new episode" fires when a show without a date gets one', async () => {
  const show = fixture('tv-900200');
  const api = fakeTmdb({ '/tv/900200': () => show, '/tv/900200/season/4': { episodes: [] } });
  const world = await createWorld({ accounts: [account('alice', { shows: '#900200' })], api });
  await world.share('alice');
  assert.equal(world.fake.sceneEvents.length, 0, 'the first reading announces nothing');
  show.next_episode_to_air = {
    ...show.last_episode_to_air,
    id: 9002401,
    name: 'Retour',
    season_number: 4,
    episode_number: 1,
    air_date: '2027-01-14',
  };
  world.clock.now += 6 * 3_600_000;
  await world.app.refresh();
  await world.app.idle();
  assert.deepEqual(world.fake.sceneEvents, [
    {
      key: TRIGGERS.NEW_EPISODE,
      data: {
        title: 'Le Bureau des pistes',
        kind: 'tv',
        kind_label: 'Série',
        detail: 'S04E01',
        episode: 'Retour',
        channel: 'Arte',
        date: 'jeu. 14 janv.',
        days_left: 40,
        users: 'Alice',
      },
    },
  ]);
  assert.ok(
    world.eventsOf('alice').some((event) => event.name === 'Le Bureau des pistes S04E01 · Retour'),
  );
});

test('a show dated one episode at a time is not announced at every episode', async () => {
  const show = fixture('tv-900100');
  const api = fakeTmdb({ '/tv/900100': () => show });
  const world = await sharedWorld({ api });
  show.next_episode_to_air = {
    ...show.next_episode_to_air,
    id: 9001023,
    episode_number: 4,
    air_date: '2026-12-15',
  };
  world.clock.now = at('2026-12-09T12:00:00Z');
  await world.app.refresh();
  await world.app.idle();
  assert.equal(world.fake.sceneEvents.length, 0);
});

test('a weekly show without a next episode for a few days is not announced', async () => {
  const show = fixture('tv-900100');
  const api = fakeTmdb({ '/tv/900100': () => show });
  const world = await sharedWorld({ api });
  // 9 December: S02E03 aired yesterday, TMDB has no next episode yet...
  const next = show.next_episode_to_air;
  show.last_episode_to_air = next;
  show.next_episode_to_air = null;
  world.clock.now = at('2026-12-09T12:00:00Z');
  await world.app.refresh();
  await world.app.idle();
  // ...then dates S02E04 a reading later.
  show.next_episode_to_air = { ...next, id: 9001023, episode_number: 4, air_date: '2026-12-15' };
  world.clock.now += 7 * 3_600_000;
  await world.app.refresh();
  await world.app.idle();
  assert.equal(world.fake.sceneEvents.length, 0);
});

test('"next release": a title, a kind, or the soonest of all, with the week count', async () => {
  const world = await sharedWorld();
  const run = async (fields) => (await world.fake.sceneAction('next_release', fields)).data.outputs;
  assert.deepEqual(await run({}), {
    found: 1,
    title: 'Aurores boréales',
    kind: 'Série',
    detail: 'S02E03',
    episode: 'Épisode 3',
    date: 'mar. 8 déc.',
    days_left: 3,
    status: 'Sortie datée',
    this_week: 2,
  });
  const movie = await run({ kind: 'movie' });
  assert.equal(movie.title, 'Les Phares');
  assert.equal(movie.this_week, 1);
  const winter = await run({ title: 'le long' });
  assert.equal(winter.detail, 'Au cinéma');
  assert.equal(winter.days_left, 11);
  assert.equal(winter.this_week, 0);
  assert.equal((await run({ title: 'Game of Thrones' })).status, 'Terminée');
  assert.equal((await run({ title: 'Projet sans titre' })).days_left, -1);
  assert.equal((await run({ title: 'Projet' })).status, 'Pas encore de date');
  const lost = await run({ title: 'Lost' });
  assert.equal(lost.found, 0);
  assert.equal(lost.this_week, 0, 'a title not found counts nothing');
});

test('the widget counts the week, lists the coming releases and where each title stands', async () => {
  const world = await sharedWorld();
  const get = async (settings, language = 'en') =>
    (await world.fake.widgetGet(RELEASES_WIDGET, { settings, language, units: 'metric' })).data
      .content;
  const content = await get({ days: '14' });
  assert.deepEqual(validateWidgetContent(content), []);
  const [count, list, status] = content.components;
  assert.deepEqual(count, { type: 'value', label: 'This week', value: 2, icon: 'film' });
  assert.deepEqual(
    list.items.map((item) => [item.title, item.subtitle]),
    [
      ['Aurores boréales', 'S02E03 · Tue 8 Dec · Apple TV+'],
      ['Les Phares', 'In theaters · Wed 9 Dec'],
      ['Aurores boréales', 'S02E04 · Tue 15 Dec · Apple TV+'],
      ['Le Long Hiver', 'In theaters · Wed 16 Dec'],
    ],
  );
  assert.deepEqual(list.items[3].links, [
    { url: 'https://www.themoviedb.org/movie/900001', label: 'TMDB' },
  ]);
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Aurores boréales', 'In 3 days'],
      ['Le Long Hiver', 'In 11 days'],
      ['Projet sans titre', 'No date yet'],
      ['Game of Thrones', 'Ended'],
    ],
    'the popular movies are not in the status',
  );
  const short = await get({
    show_status: false,
    show_count: false,
    show_popular: false,
    kind: 'movie',
    days: '7',
  });
  assert.deepEqual(validateWidgetContent(short), []);
  assert.deepEqual(short.components, [
    { type: 'text', variant: 'caption', text: 'No release in this period.' },
  ]);
  world.clock.now = at('2026-12-07T23:30:00Z'); // Tuesday 00:30 in Paris
  const today = await get({ show_status: false, show_count: false }, 'fr');
  assert.deepEqual(today.components[0].items[0].badge, { text: "Aujourd'hui", color: 'success' });
});

test('the widget says when nothing is shared', async () => {
  const world = await createWorld({ accounts: [account('alice', { movies: '#900001' })] });
  const ack = await world.fake.widgetGet(RELEASES_WIDGET, { settings: {}, language: 'de' });
  assert.match(ack.data.content.components[0].text, /Kein geteilter Kalender/);
});

test('"Search a title" lists movies and shows with their ids; failures are red', async () => {
  const api = fakeTmdb({ '/search/tv?fight club': fixture('search-tv-breaking-bad') });
  const world = await createWorld({ api });
  const found = await world.fake.action('search', { query: 'Fight Club' });
  assert.equal(found.success, true);
  assert.equal(
    found.data.message.en,
    'Found: Movie Fight Club (1999, #550) · Movie Zombie Fight Club (2014, #289732) · TV show Breaking Bad (2008, #1396). Add the id (#…) to your list.',
  );
  assert.ok(Object.values(found.data.message).every((text) => text.length <= 200));
  const empty = await world.fake.action('search', { query: 'zzz' });
  assert.equal(empty.success, false);
  assert.equal(empty.error.fr, 'Rien trouvé sur TMDB pour « zzz ».');
  const missing = await world.fake.action('search', { query: ' ' });
  assert.equal(missing.success, false);
  assert.match(missing.error.es, /Escriba un título/);
  api.fail = true;
  const down = await world.fake.action('search', { query: 'Fight Club' });
  assert.equal(down.success, false);
  assert.match(down.error.fr, /TMDB est illisible/);
});

test('"Check" without a key is red', async () => {
  const world = await createWorld({ config: {} });
  const ack = await world.fake.action('check', {});
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /^No TMDB key/);
});
