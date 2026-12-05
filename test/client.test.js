// -----------------------------------------------------------------------------
// The TMDB client against the fake server: authentication, the documented
// error answers (401 status_code 7, 404 status_code 34, 429 status_code 25),
// spacing, and no key nor URL in any error.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY, NOW, fakeTmdb } from './helpers/world.js';
import { MIN_SPACING_MS, createTmdb, isBearerToken } from '../src/tmdb.js';

function client(api, key = KEY) {
  let clock = NOW;
  const slept = [];
  const tmdb = createTmdb({
    getKey: () => key,
    getLanguage: () => 'de',
    fetch: api.fetch,
    now: () => clock,
    sleep: async (ms) => {
      slept.push(ms);
      clock += ms;
    },
  });
  return { tmdb, slept };
}

test('a v3 key goes in the query, a v4 token in the header', () => {
  assert.equal(isBearerToken(KEY), false);
  assert.equal(isBearerToken(fakeTmdb().token), true);
});

test('reads a movie with its release dates, in the configured language', async () => {
  const api = fakeTmdb();
  const { tmdb } = client(api);
  const movie = await tmdb.movie(900001);
  assert.equal(movie.title, 'Le Long Hiver');
  const [request] = api.requests;
  assert.equal(request.url.pathname, '/3/movie/900001');
  assert.equal(request.url.searchParams.get('append_to_response'), 'release_dates');
  assert.equal(request.url.searchParams.get('language'), 'de-DE');
});

test('a wrong key is an auth error that names neither the key nor the URL', async () => {
  const { tmdb } = client(fakeTmdb(), 'wrong-key');
  await assert.rejects(tmdb.movie(11), (err) => {
    assert.equal(err.auth, true);
    assert.equal(err.status, 401);
    assert.doesNotMatch(err.message, /wrong-key|https?:/);
    return true;
  });
  const empty = client(fakeTmdb(), '');
  await assert.rejects(empty.tmdb.movie(11), (err) => err.auth === true);
});

test('404 is null, a season without episodes an error', async () => {
  const api = fakeTmdb();
  const { tmdb } = client(api);
  assert.equal(await tmdb.movie(42), null);
  await assert.rejects(tmdb.season(900100, 9), /no episodes for season 9/);
});

test('429: waits for Retry-After and tries again, twice at most', async () => {
  let answers = [429, 200];
  const api = fakeTmdb({
    '/movie/upcoming': () => (answers.shift() === 429 ? 429 : { results: [{ id: 1 }] }),
  });
  const { tmdb, slept } = client(api);
  assert.deepEqual(await tmdb.upcoming('FR'), [{ id: 1 }]);
  assert.deepEqual(slept, [2000], 'Retry-After: 2');
  answers = [429, 429, 429];
  await assert.rejects(tmdb.upcoming('FR'), /HTTP 429 \(rate limited\)/);
});

test('calls are spaced, and a network failure names no URL', async () => {
  const api = fakeTmdb();
  const { tmdb, slept } = client(api);
  await tmdb.tv(1399);
  await tmdb.tv(1399);
  assert.deepEqual(slept, [MIN_SPACING_MS]);
  api.fail = true;
  await assert.rejects(tmdb.tv(1399), (err) => {
    assert.equal(err.message, 'TMDB unreachable (EAI_AGAIN)');
    return true;
  });
});

test('searches return the documented results', async () => {
  const { tmdb } = client(fakeTmdb());
  const movies = await tmdb.searchMovies('Fight Club');
  assert.equal(movies[0].id, 550);
  const shows = await tmdb.searchShows('Breaking Bad');
  assert.equal(shows[0].name, 'Breaking Bad');
  assert.deepEqual(await tmdb.searchShows('nothing like it'), []);
});
