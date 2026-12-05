// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The manifest is validated by the store indexer, but nothing there can know
// which handlers the code actually registers — these tests keep both in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEFAULT_CONFIG, LANGUAGES, MOVIES_KEY, POPULAR_KEY, SHOWS_KEY } from '../src/config.js';
import { CHECK_ACTION, SEARCH_ACTION } from '../src/app.js';
import { KINDS, ORIGINS, SCENE_ACTIONS, SCENE_TRIGGER_KEYS } from '../src/scenes.js';
import { RELEASES_WIDGET, WIDGET_DAYS, WIDGET_KINDS } from '../src/widgets.js';
import { account, createWorld, fakeTmdb } from './helpers/world.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const optionsOf = (field) => field.options.map((option) => option.value);
const field = (list, key) => list.find((entry) => entry.key === key);

test('a cloud calendar integration, for Gladys 5.2.0 and later', () => {
  // `type: "calendar"` and `account_schema` came with 5.2.0.
  assert.equal(manifest.type, 'calendar');
  assert.equal(manifest.gladys_version, '>=5.2.0');
  assert.deepEqual(manifest.categories, ['multimedia']);
  // Everything comes from api.themoviedb.org.
  assert.deepEqual(manifest.transports, ['cloud']);
});

test('the account holds the two lists and the popular movies, optional', () => {
  const [intro, ...fields] = manifest.account_schema;
  assert.equal(intro.type, 'section');
  assert.deepEqual(keysOf(fields), [MOVIES_KEY, SHOWS_KEY, POPULAR_KEY]);
  for (const entry of fields) {
    assert.equal(entry.required, false);
  }
  assert.equal(field(fields, POPULAR_KEY).type, 'boolean');
  assert.equal(field(fields, POPULAR_KEY).default, false);
});

test('config_schema defaults and choices are the ones of the code', () => {
  const settings = manifest.config_schema.filter((item) => item.type !== 'section');
  for (const entry of settings.filter((item) => item.type !== 'secret')) {
    assert.equal(DEFAULT_CONFIG[entry.key], entry.default, `default of ${entry.key}`);
  }
  assert.deepEqual(Object.keys(DEFAULT_CONFIG).sort(), keysOf(settings).sort());
  assert.equal(field(settings, 'api_key').type, 'secret');
  assert.deepEqual(optionsOf(field(manifest.config_schema, 'language')), LANGUAGES);
});

test('the TMDB notice is in the configuration, in every language', () => {
  const intro = manifest.config_schema[0];
  assert.match(
    intro.description.en,
    /This product uses the TMDB API but is not endorsed or certified by TMDB\./,
  );
  for (const text of Object.values(intro.description)) {
    assert.match(text, /TMDB/);
  }
});

test('every declared action, scene action and widget has a handler', async () => {
  const world = await createWorld({
    accounts: [account('alice', { movies: '#900001' })],
    api: fakeTmdb({ '/search/movie?severance': { results: [{ id: 1, title: 'X' }] } }),
  });
  await world.share('alice');
  assert.deepEqual(keysOf(manifest.actions), [CHECK_ACTION, SEARCH_ACTION]);
  for (const key of keysOf(manifest.actions)) {
    const ack = await world.fake.action(key, { query: 'Severance' });
    assert.equal(ack.success, true, `${key}: ${JSON.stringify(ack.error)}`);
    assert.deepEqual(Object.keys(ack.data.message), LANGUAGES);
  }
  assert.deepEqual(keysOf(manifest.scene_actions), Object.keys(SCENE_ACTIONS));
  for (const key of keysOf(manifest.scene_actions)) {
    const declared = field(manifest.scene_actions, key);
    assert.deepEqual(keysOf(declared.fields), ['title', 'kind']);
    assert.deepEqual(optionsOf(field(declared.fields, 'kind')), KINDS);
    for (const fields of [{}, { title: 'nothing like it' }]) {
      const ack = await world.fake.sceneAction(key, fields);
      assert.equal(ack.success, true, `${key}: ${ack.error}`);
      assert.deepEqual(Object.keys(ack.data.outputs), keysOf(declared.outputs));
    }
  }
  assert.deepEqual(keysOf(manifest.widgets), [RELEASES_WIDGET]);
  const ack = await world.fake.widgetGet(RELEASES_WIDGET, {
    settings: {},
    language: 'en',
    units: 'metric',
  });
  assert.equal(ack.success, true);
});

test('the scene triggers fired by the code are the declared ones, with their filters', async () => {
  assert.deepEqual(keysOf(manifest.scene_triggers), SCENE_TRIGGER_KEYS);
  const today = field(manifest.scene_triggers, 'release_today');
  assert.deepEqual(keysOf(today.fields), ['title', 'kind', 'origin']);
  assert.deepEqual(optionsOf(field(today.fields, 'kind')), KINDS);
  assert.deepEqual(optionsOf(field(today.fields, 'origin')), ORIGINS);

  // Every key the code sends is a declared field or variable, and the other way round.
  const world = await createWorld({ accounts: [account('alice', { shows: '#900100' })] });
  await world.share('alice');
  world.clock.now = Date.parse('2026-12-08T08:00:10Z');
  await world.app.tick();
  const [event] = world.fake.sceneEvents;
  const declared = [...keysOf(today.fields), ...keysOf(today.variables)];
  assert.deepEqual(
    Object.keys(event.data).filter((key) => !declared.includes(key)),
    [],
  );
  assert.deepEqual(
    keysOf(today.variables).filter((key) => !(key in event.data)),
    [],
  );
  const announced = field(manifest.scene_triggers, 'new_episode');
  assert.deepEqual(keysOf(announced.fields), ['title']);
  assert.deepEqual(keysOf(announced.variables), [
    'title',
    'detail',
    'episode',
    'channel',
    'date',
    'days_left',
    'users',
  ]);
});

test('the widget settings are the ones the code reads', () => {
  const [widget] = manifest.widgets;
  assert.deepEqual(keysOf(widget.settings), [
    'kind',
    'days',
    'show_count',
    'show_status',
    'show_popular',
  ]);
  assert.deepEqual(optionsOf(field(widget.settings, 'kind')), WIDGET_KINDS);
  assert.deepEqual(optionsOf(field(widget.settings, 'days')), WIDGET_DAYS);
  for (const key of ['show_count', 'show_status', 'show_popular']) {
    assert.equal(field(widget.settings, key).default, true);
  }
});

test('the manifest version is the package version, and the image is tagged with it', () => {
  // The Release workflow writes all three: a mismatch means one was edited by
  // hand, and Gladys would offer a version whose image is another one.
  assert.equal(manifest.version, pkg.version, 'manifest version must match package.json');
  assert.equal(manifest.docker_image, `ghcr.io/guim31/gladys-tmdb:${manifest.version}`);
  assert.equal(
    manifest.cover_image,
    'https://raw.githubusercontent.com/guim31/gladys-tmdb/main/cover.png',
  );
});

test('section fields are purely presentational', () => {
  for (const section of [...manifest.config_schema, ...manifest.account_schema].filter(
    (entry) => entry.type === 'section',
  )) {
    assert.equal(section.required, undefined);
    assert.equal(section.default, undefined);
    assert.equal(section.placeholder, undefined);
  }
});

test('the catalog description holds 10 to 100 characters per language', () => {
  for (const [language, text] of Object.entries(manifest.description)) {
    assert.ok(text.length >= 10 && text.length <= 100, `${language}: ${text.length}`);
  }
});
