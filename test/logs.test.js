// -----------------------------------------------------------------------------
// Quiet logs: nothing at info for a normal refresh or a release of the day; a
// failure repeated at every retry is logged once, and its end once; never a
// key nor a URL.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY, account, createWorld, fakeTmdb } from './helpers/world.js';

/** Captures the lines of the SDK logger (console.log / console.error). */
function captureLogs(t) {
  const previous = process.env.LOG_LEVEL;
  delete process.env.LOG_LEVEL; // the default level: info
  t.after(() => {
    if (previous !== undefined) {
      process.env.LOG_LEVEL = previous;
    }
  });
  const lines = [];
  const keep = (...args) => lines.push(args.map(String).join(' '));
  t.mock.method(console, 'log', keep);
  t.mock.method(console, 'error', keep);
  t.mock.method(console, 'warn', keep);
  return {
    above: () => lines.filter((line) => !line.includes('[DEBUG]')),
    all: () => lines,
    clear: () => lines.splice(0),
  };
}

test('a normal day writes nothing at info: refreshes and releases of the day', async (t) => {
  const world = await createWorld({
    accounts: [account('alice', { movies: '#900001', shows: '#900100', popular: true })],
  });
  await world.share('alice');
  const logs = captureLogs(t);
  for (let hour = 0; hour < 72; hour += 1) {
    world.clock.now += 3_600_000;
    await world.app.refresh();
    await world.app.idle();
    await world.app.tick();
  }
  assert.ok(world.api.calls.length > 5, 'TMDB read again');
  assert.deepEqual(logs.above(), []);
});

test('TMDB down: one line at the first failure, one when it works again', async (t) => {
  const api = fakeTmdb();
  const world = await createWorld({ accounts: [account('alice', { movies: '#900001' })], api });
  const logs = captureLogs(t);
  api.fail = true;
  world.app.catalog.clear();
  for (let i = 0; i < 3; i += 1) {
    world.clock.now += 3_600_000;
    await world.app.refresh();
    await world.app.idle();
  }
  const errors = logs.above();
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Refresh failed: alice: TMDB unreachable for 1 title/);
  logs.clear();
  api.fail = false;
  await world.app.refresh();
  await world.app.idle();
  assert.equal(logs.above().length, 1);
  assert.match(logs.above()[0], /Synchronization works again/);
});

test('a refused key is said once, and its value never appears', async (t) => {
  const world = await createWorld({ accounts: [account('alice', { movies: '#900001' })] });
  const logs = captureLogs(t);
  process.env.LOG_LEVEL = 'debug';
  await world.fake.configUpdated({ api_key: 'secret-wrong-key' });
  await world.app.idle();
  for (let i = 0; i < 3; i += 1) {
    world.clock.now += 3_600_000;
    await world.app.refresh();
    await world.app.idle();
  }
  const text = logs.all().join('\n');
  assert.doesNotMatch(text, /secret-wrong-key|api_key=|https?:\/\/api/);
  assert.doesNotMatch(text, new RegExp(KEY));
  assert.equal(logs.all().filter((line) => /TMDB refuses the key/.test(line)).length, 1);
});
