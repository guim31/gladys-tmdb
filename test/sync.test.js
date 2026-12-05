// -----------------------------------------------------------------------------
// The calendars: one per enabled user, filled with the releases of the movies
// and the episodes of the shows they follow (fixtures: TMDB's documented
// answers, dates moved around 5 December 2026).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY, account, createWorld, fakeTmdb, fixture } from './helpers/world.js';
import { parseTitleList } from '../src/config.js';
import { movieReleases } from '../src/releases.js';

const MOVIES = '#11, 900001, Fight Club, #900002, zzz unknown';
const SHOWS = 'https://www.themoviedb.org/tv/900100-northern-lights, #1399, 900200';

test('a user gets a releases calendar with the movies and the episodes of the window', async () => {
  const world = await createWorld({
    accounts: [account('alice', { movies: MOVIES, shows: SHOWS })],
  });
  const calendar = world.calendarOf('alice');
  assert.equal(calendar.external_id, 'ext:test-integration:alice:releases');
  assert.equal(calendar.name, 'Sorties films et séries');
  assert.equal(calendar.shared, false, 'private until the user shares it');
  const events = world.eventsOf('alice');
  assert.deepEqual(
    events.map((event) => `${event.start} ${event.name}`),
    [
      '2026-11-24 Aurores boréales S02E01 · Épisode 1',
      '2026-12-01 Aurores boréales S02E02 · Épisode 2',
      '2026-12-08 Aurores boréales S02E03 · Épisode 3',
      '2026-12-15 Aurores boréales S02E04 · Épisode 4',
      '2026-12-16 Le Long Hiver · Au cinéma',
      '2026-12-22 Aurores boréales S02E05 · Épisode 5',
      '2026-12-29 Aurores boréales S02E06 · Épisode 6',
      '2027-01-05 Aurores boréales S02E07 · Épisode 7',
      '2027-01-12 Aurores boréales S02E08 · Épisode 8',
      '2027-04-14 Le Long Hiver · En numérique (Canal+)',
    ],
  );
  const cinema = events.find((event) => event.name === 'Le Long Hiver · Au cinéma');
  assert.deepEqual(cinema, {
    calendar_external_id: calendar.external_id,
    external_id: 'ext:test-integration:alice:movie-900001-theatrical',
    name: 'Le Long Hiver · Au cinéma',
    start: '2026-12-16',
    full_day: true,
    description: cinema.description,
    url: 'https://www.themoviedb.org/movie/900001',
  });
  assert.match(cinema.description, /^Une ville du Grand Nord/);
  assert.match(cinema.description, /sans être approuvé ni certifié par TMDB\.$/);
  assert.equal(events[2].location, 'Apple TV+');
  assert.equal(events[2].url, 'https://www.themoviedb.org/tv/900100/season/2/episode/3');
});

test('the calendar description says what was matched, and what was not', async () => {
  const world = await createWorld({
    accounts: [account('alice', { movies: MOVIES, shows: SHOWS }, 'en')],
  });
  const { description, name } = world.calendarOf('alice');
  assert.equal(name, 'Movie and TV releases', 'the language of the user');
  assert.match(description, /Followed: Star Wars \(1977, #11\), Le Long Hiver \(2026, #900001\)/);
  assert.match(description, /Fight Club \(1999, #550\)/);
  assert.match(description, /Game of Thrones \(2011, #1399\)/);
  assert.match(description, /Not found on TMDB: zzz unknown\./);
  assert.match(
    description,
    /This product uses the TMDB API but is not endorsed or certified by TMDB\.$/,
  );
  assert.ok(description.length <= 500);
});

test('the release dates are the ones of the configured country', async () => {
  const movie = fixture('movie-900001');
  assert.deepEqual(
    movieReleases(movie, 'US').map((release) => [release.type, release.day, release.note]),
    [
      ['theatrical', '2026-12-11', ''],
      ['digital', '2027-02-02', 'VOD'],
    ],
  );
  // No date in the country: the primary release date, marked as such.
  assert.deepEqual(
    movieReleases(movie, 'JP').map((release) => [release.type, release.day]),
    [['release', '2026-12-11']],
  );
  // Fight Club in France (TMDB's documented answer): the first theatrical
  // release and the first digital one, not the re-release nor the DVD.
  assert.deepEqual(
    movieReleases(fixture('movie-11'), 'FR').map((release) => [release.type, release.day]),
    [
      ['theatrical', '1999-11-10'],
      ['digital', '2011-09-08'],
    ],
  );
  const world = await createWorld({
    accounts: [account('alice', { movies: '#900001' })],
    config: { api_key: fakeTmdb().token, country: 'us' },
    api: fakeTmdb(),
  });
  assert.deepEqual(
    world.eventsOf('alice').map((event) => `${event.start} ${event.name}`),
    ['2026-12-11 Le Long Hiver · Au cinéma', '2027-02-02 Le Long Hiver · En numérique (VOD)'],
  );
});

test('the popular upcoming movies join the calendars that ask for them', async () => {
  const world = await createWorld({
    accounts: [account('alice', { popular: true }), account('bob', { movies: '#900001' })],
  });
  assert.deepEqual(
    world.eventsOf('alice').map((event) => `${event.start} ${event.name}`),
    [
      '2026-12-09 Les Phares · Au cinéma',
      '2026-12-16 Le Long Hiver · Au cinéma',
      '2027-04-14 Le Long Hiver · En numérique (Canal+)',
    ],
    'the movie released yesterday is left out',
  );
  assert.match(world.calendarOf('alice').description, /^Avec les films populaires à venir \(FR\)/);
  assert.equal(world.eventsOf('bob').length, 2);
  assert.equal(
    world.api.calls.filter((path) => path === '/movie/900001').length,
    1,
    'a movie in two calendars is read once',
  );
});

test('TMDB is read again after six hours, not before', async () => {
  const world = await createWorld({ accounts: [account('alice', { shows: '#900100' })] });
  assert.deepEqual(world.api.calls, ['/tv/900100', '/tv/900100/season/2']);
  world.clock.now += 3 * 3_600_000;
  await world.app.refresh();
  await world.app.idle();
  assert.equal(world.api.calls.length, 2, 'not before');
  world.clock.now += 2 * 3_600_000 + 40 * 60_000;
  await world.app.refresh();
  await world.app.idle();
  assert.equal(world.api.calls.length, 4);
});

test('"Check" reads each title once, however many users follow it', async () => {
  const world = await createWorld({
    accounts: [account('alice', { movies: '#900001' }), account('bob', { movies: '#900001' })],
  });
  world.api.calls.length = 0;
  const ack = await world.fake.action('check', {});
  assert.equal(ack.success, true);
  assert.equal(ack.data.message.fr, 'TMDB lu : 1 titre(s), 2 sortie(s) à venir.');
  assert.deepEqual(world.api.calls, ['/movie/900001']);
});

test('a title answering 404 once does not empty the calendar', async () => {
  const api = fakeTmdb();
  const world = await createWorld({ accounts: [account('alice', { shows: '#900100' })], api });
  api.routes['/tv/900100'] = 404;
  world.clock.now += 7 * 3_600_000;
  await world.app.refresh();
  await world.app.idle();
  assert.equal(world.eventsOf('alice').length, 8);
  assert.doesNotMatch(world.calendarOf('alice').description, /Introuvable/);
});

test('a title removed from the list leaves the calendar', async () => {
  const world = await createWorld({
    accounts: [account('alice', { movies: '#900001', shows: '#900100' })],
  });
  assert.equal(world.eventsOf('alice').length, 10);
  await world.editAccount('alice', { shows: '' });
  assert.equal(world.eventsOf('alice').length, 2);
  assert.doesNotMatch(world.calendarOf('alice').description, /Aurores/);
});

test('TMDB unreachable: the events stay, the calendar says so', async () => {
  const api = fakeTmdb();
  const world = await createWorld({ accounts: [account('alice', { movies: '#900001' })], api });
  api.fail = true;
  await world.editAccount('alice', { movies: '#900001, #900003' });
  assert.equal(world.eventsOf('alice').length, 2);
  assert.match(world.calendarOf('alice').description, /TMDB injoignable.*#900003/);
  api.fail = false;
  world.clock.now += 3_600_000;
  await world.app.refresh();
  await world.app.idle();
  assert.equal(world.eventsOf('alice').length, 3);
  assert.doesNotMatch(world.calendarOf('alice').description, /injoignable/);
});

test('no key: the calendar says so, TMDB is not called, the status is red', async () => {
  const world = await createWorld({
    accounts: [account('alice', { movies: '#900001' })],
    config: {},
  });
  assert.equal(world.api.requests.length, 0);
  assert.match(world.calendarOf('alice').description, /^Pas de clé TMDB/);
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.de, /Kein TMDB-Schlüssel/);
  await world.fake.configUpdated({ api_key: KEY });
  await world.app.idle();
  assert.equal(world.eventsOf('alice').length, 2);
  assert.equal(world.fake.connectionStatus.connected, true);
});

test('a wrong key: TMDB answers 401, nothing is pruned, the status says it', async () => {
  const world = await createWorld({ accounts: [account('alice', { movies: '#900001' })] });
  assert.equal(world.eventsOf('alice').length, 2);
  await world.fake.configUpdated({ api_key: 'wrong-key' });
  await world.app.idle();
  assert.equal(world.eventsOf('alice').length, 2, 'the events stay');
  assert.match(world.calendarOf('alice').description, /^TMDB refuse la clé/);
  assert.deepEqual(world.fake.connectionStatus, {
    connected: false,
    message: {
      en: 'TMDB refuses the key: an administrator checks it in the configuration.',
      fr: 'TMDB refuse la clé : un administrateur la vérifie dans la configuration.',
      de: 'TMDB lehnt den Schlüssel ab: Eine Person mit Adminrechten prüft ihn.',
      es: 'TMDB rechaza la clave: un administrador la comprueba en la configuración.',
    },
  });
  const check = await world.fake.action('check', {});
  assert.equal(check.success, false);
  assert.match(check.error.fr, /TMDB refuse la clé/);
});

test('a key revoked at TMDB is red even when every title is cached', async () => {
  const api = fakeTmdb();
  const world = await createWorld({ accounts: [account('alice', { movies: '#900001' })], api });
  api.revoked = true;
  world.clock.now += 3_600_000;
  const check = await world.fake.action('check', {});
  assert.equal(check.success, false);
  assert.match(check.error.en, /TMDB refuses the key/);
  assert.match(world.calendarOf('alice').description, /^TMDB refuse la clé/);
  assert.equal(world.eventsOf('alice').length, 2, 'the events stay');
  assert.equal(world.fake.connectionStatus.connected, false);
});

test('popular movies TMDB cannot give do not hold back the followed titles', async () => {
  const api = fakeTmdb();
  const world = await createWorld({ accounts: [account('alice', { popular: true })], api });
  assert.equal(world.eventsOf('alice').length, 3);
  api.routes['/movie/upcoming'] = 500;
  world.clock.now += 7 * 3_600_000;
  await world.editAccount('alice', { movies: '#900003, #11' });
  assert.equal(world.eventsOf('alice').length, 3, 'the popular movies of the last reading stay');
  assert.doesNotMatch(world.calendarOf('alice').description, /injoignable/);
});

test('after a restart, popular movies TMDB cannot give hold the publication back', async () => {
  const api = fakeTmdb({ '/movie/upcoming': 500 });
  const world = await createWorld({
    accounts: [account('alice', { movies: '#900001', popular: true })],
    calendars: [
      {
        user: 'alice',
        external_id: 'ext:test-integration:alice:releases',
        name: 'Sorties films et séries',
        sync: true,
        shared: false,
      },
    ],
    api,
  });
  assert.match(world.calendarOf('alice').description, /TMDB injoignable.*films populaires à venir/);
  assert.equal(world.eventsOf('alice').length, 0, 'nothing published, nothing pruned');
  api.routes['/movie/upcoming'] = fixture('upcoming-fr');
  await world.app.refresh();
  await world.app.idle();
  assert.equal(world.eventsOf('alice').length, 3);
});

test('a read access token goes in the Authorization header, never in the URL', async () => {
  const api = fakeTmdb();
  const world = await createWorld({
    accounts: [account('alice', { movies: '#900001' })],
    config: { api_key: api.token },
    api,
  });
  assert.equal(world.eventsOf('alice').length, 2);
  for (const request of api.requests) {
    assert.equal(request.url.searchParams.get('api_key'), null);
    assert.equal(request.headers.authorization, `Bearer ${api.token}`);
    assert.equal(request.url.searchParams.get('language'), 'fr-FR');
  }
});

test('a calendar switched off is not written, a disabled user is forgotten', async () => {
  const world = await createWorld({ accounts: [account('alice', { movies: '#900001' })] });
  world.calendarOf('alice').sync = false;
  world.fake.calendarEvents.length = 0;
  await world.fake.calendarAccountUpdated('alice');
  await world.app.idle();
  assert.equal(world.eventsOf('alice').length, 0);
  world.fake.calendarAccounts.length = 0;
  world.fake.calendars.length = 0;
  await world.fake.calendarAccountUpdated('alice');
  await world.app.idle();
  assert.equal(world.app.syncer.users.size, 0);
  assert.equal(world.app.catalog.titles.size, 0, 'nobody follows #900001 any more');
});

test('an empty account publishes an empty calendar that says what to do', async () => {
  const world = await createWorld({ accounts: [account('alice')] });
  assert.match(world.calendarOf('alice').description, /^Rien de suivi/);
  assert.equal(world.api.calls.length, 0);
});

test('the lists accept titles, ids and addresses, without duplicates, 25 at most', () => {
  assert.deepEqual(
    parseTitleList(
      ' Dune ;#603\nhttps://www.themoviedb.org/movie/603-the-matrix, https://www.themoviedb.org/fr/tv/1396, 11,, ',
      'movie',
    ),
    {
      entries: [
        { kind: 'movie', query: 'Dune', raw: 'Dune' },
        { kind: 'movie', id: 603, raw: '#603' },
        { kind: 'tv', id: 1396, raw: 'https://www.themoviedb.org/fr/tv/1396' },
        { kind: 'movie', id: 11, raw: '11' },
      ],
      dropped: 0,
    },
  );
  const many = Array.from({ length: 30 }, (_, i) => `#${i + 1}`).join(',');
  assert.equal(parseTitleList(many, 'tv').entries.length, 25);
  assert.equal(parseTitleList(many, 'tv').dropped, 5);
});
