'use strict';
// 182 `doflow models --action sync --enable-new`: the models a sync finds new are appended, once, to the USER layer's
// `models.enabled` through the settings writer `config set` uses, and nothing else is written. A scratch HOME and XDG folder,
// scratch fake harness CLIs on PATH and an injected listing exec: no real CLI runs and no real settings are read or written.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createScratch, childEnv } = require('../helper/scratch-env.ts');
const { linkBin } = require('../helper/fake-harness-cli.ts');
const { handleModelsCommand } = require('../../src/runtime/models/command.ts');
const { enableNewModels } = require('../../src/runtime/models/enable-new.ts');
const { readCatalogue } = require('../../src/runtime/models/catalogue.ts');

const SKIP = { skip: process.platform === 'win32' && 'the fake CLIs are linked by symlink on POSIX' };

/** A scratch project and user config with `opencode` (provider in the id) and `agy` (bare ids) on PATH. */
function setup(prefix: string, userSettings: any = { 'storage.prune': 'off' }) {
  const scratch = createScratch(prefix);
  const env = childEnv(scratch, { PATH: linkBin(path.join(scratch.dir, 'bin'), ['opencode', 'agy']) });
  const project = path.join(scratch.dir, 'project');
  fs.mkdirSync(project, { recursive: true });
  const settingsFile = path.join(scratch.xdg, 'doflow', 'settings.json');
  fs.writeFileSync(settingsFile, `${JSON.stringify({ schema: 1, ...userSettings }, null, 2)}\n`);
  const settings = () => fs.readFileSync(settingsFile, 'utf8');
  /** The listing each fake answers: `opencode models` one `<provider>/<id>` per line, `agy models` `<id>\t<name>` per line. */
  let lists = { opencode: '', agy: '' };
  const listExecImpl = async (file: string) => (path.basename(file) === 'agy' ? lists.agy : lists.opencode);
  async function sync(extra: any = {}, offered: { opencode?: string; agy?: string } = lists) {
    lists = { opencode: offered.opencode ?? lists.opencode, agy: offered.agy ?? lists.agy };
    let out = '';
    let err = '';
    const log = console.log;
    const error = console.error;
    console.log = (msg: any) => { out += `${msg}\n`; };
    console.error = (msg: any) => { err += `${msg}\n`; };
    try {
      const code = await handleModelsCommand({ action: 'sync', actionGiven: true, projectRoot: project, env, interactive: false, syncOptions: { listExecImpl }, ...extra });
      return { code, out, err };
    } finally { console.log = log; console.error = error; }
  }
  return { scratch, env, project, settingsFile, settings, sync };
}

const enabledOf = (s: any) => JSON.parse(s.settings())['models.enabled'];

test('without --enable-new a sync that finds new models leaves the settings byte for byte as they were', SKIP, async () => {
  const s = setup('doflow-enable-new-off-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  const before = s.settings();
  const second = await s.sync({}, { opencode: 'p/old\np/fresh\n', agy: 'agy-old\tOld\nagy-fresh\tFresh\n' });
  assert.equal(second.code, 0);
  assert.match(second.out, /new since the last sync: p\/fresh/);
  assert.match(second.out, /new since the last sync: agy-fresh/);
  assert.match(second.out, /opencode: 1 model not yet enabled \(p\/fresh\)\. Run: doflow models --action sync --harness opencode --enable-new/, 'the sync suggests how to enable them');
  assert.doesNotMatch(second.out, /--enable-new: /, 'and runs nothing');
  assert.equal(s.settings(), before);
  assert.deepEqual(fs.readdirSync(path.dirname(s.settingsFile)).filter((name: string) => name.startsWith('settings')), ['settings.json'], 'no backup or lock file either');
});

test('a sync of one harness without --enable-new leaves the settings byte for byte as they were and writes no backup', SKIP, async () => {
  const s = setup('doflow-enable-new-off-one-');
  await s.sync({ harness: 'opencode' }, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  const before = s.settings();
  const second = await s.sync({ harness: 'opencode' }, { opencode: 'p/old\np/fresh\n' });
  assert.equal(second.code, 0);
  assert.match(second.out, /new since the last sync: p\/fresh/);
  assert.match(second.out, /Run: doflow models --action sync --harness opencode --enable-new/);
  assert.doesNotMatch(second.out, /--enable-new: /);
  assert.equal(s.settings(), before);
  assert.deepEqual(fs.readdirSync(path.dirname(s.settingsFile)).filter((name: string) => name.startsWith('settings')), ['settings.json'], 'no backup or lock file either');
  const json = JSON.parse((await s.sync({ harness: 'opencode', json: true })).out);
  assert.equal(json.enableNew, undefined);
  assert.equal(s.settings(), before);
});

test('--enable-new appends the new ids once to the user layer, keeps what was there, and a second run adds nothing', SKIP, async () => {
  const s = setup('doflow-enable-new-on-', { 'storage.prune': 'off', 'models.enabled': ['kept-one', 'p/fresh'] });
  assert.equal((await s.sync({ enableNew: true }, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' })).code, 0, 'a first sync has nothing to compare with');
  assert.deepEqual(enabledOf(s), ['kept-one', 'p/fresh']);

  const second = await s.sync({ enableNew: true }, { opencode: 'p/old\np/fresh\nq/other\n', agy: 'agy-old\tOld\nagy-fresh\tFresh\n' });
  assert.equal(second.code, 0);
  // `p/fresh` was already enabled (the composed id), so only the two others are added, in listing order.
  assert.deepEqual(enabledOf(s), ['kept-one', 'p/fresh', 'q/other', 'agy-fresh']);
  assert.match(second.out, /--enable-new: added to models.enabled \(user layer, .*settings\.json\): q\/other, agy-fresh\n/);
  assert.equal(JSON.parse(s.settings())['storage.prune'], 'off', 'other keys are kept');
  assert.ok(fs.existsSync(`${s.settingsFile}.config.bak`), 'the replaced bytes are kept, as config set keeps them');

  const written = s.settings();
  const third = await s.sync({ enableNew: true });
  assert.match(third.out, /--enable-new: nothing pending; models.enabled is unchanged\./);
  assert.equal(s.settings(), written);
});

test('a harness that puts the provider in the id gets the composed id, a harness that does not gets the bare id', SKIP, async () => {
  const s = setup('doflow-enable-new-ids-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  await s.sync({ enableNew: true }, { opencode: 'p/old\nprov/model-x\n', agy: 'agy-old\tOld\nagy-x\tX\n' });
  assert.deepEqual(enabledOf(s), ['prov/model-x', 'agy-x']);
  const catalogue = readCatalogue(s.project);
  assert.deepEqual(catalogue.harnesses.opencode.offeredModels.map((m: any) => [m.provider, m.id]), [['p', 'old'], ['prov', 'model-x']]);
});

test('--enable-new on one harness enables only that harness new models', SKIP, async () => {
  const s = setup('doflow-enable-new-one-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  const out = await s.sync({ enableNew: true, harness: 'antigravity' }, { opencode: 'p/old\np/skipped\n', agy: 'agy-old\tOld\nagy-new\tNew\n' });
  assert.equal(out.code, 0);
  assert.deepEqual(enabledOf(s), ['agy-new']);
});

test('--enable-new writes no project file, no workers.models and no local layer', SKIP, async () => {
  const bindings = { codex: { frontier: 'bound-model' } };
  const s = setup('doflow-enable-new-scope-', { 'storage.prune': 'off', 'workers.models': bindings });
  const projectSettings = path.join(s.project, '.doflow', 'settings.json');
  fs.mkdirSync(path.dirname(projectSettings), { recursive: true });
  const projectBytes = `${JSON.stringify({ schema: 1, 'models.enabled': ['p/fresh', 'p/old'] })}\n`;
  fs.writeFileSync(projectSettings, projectBytes);
  await s.sync({ enableNew: true }, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  await s.sync({ enableNew: true }, { opencode: 'p/old\np/fresh\n' });
  assert.equal(fs.readFileSync(projectSettings, 'utf8'), projectBytes);
  assert.equal(fs.existsSync(path.join(s.project, '.doflow', 'settings.local.json')), false);
  assert.deepEqual(JSON.parse(s.settings())['workers.models'], bindings);
  assert.deepEqual(enabledOf(s), ['p/fresh']);
});

test('--enable-new in --json carries what was added, and a sync with nothing new says so', SKIP, async () => {
  const s = setup('doflow-enable-new-json-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  const out = await s.sync({ enableNew: true, json: true }, { opencode: 'p/old\np/fresh\n' });
  const parsed = JSON.parse(out.out);
  assert.deepEqual(parsed.enableNew.added, ['p/fresh']);
  assert.match(parsed.enableNew.file, /settings\.json$/);
  assert.deepEqual(parsed.harnesses.opencode.changes.new, ['p/fresh']);
  const none = JSON.parse((await s.sync({ enableNew: true, json: true })).out);
  assert.deepEqual([none.enableNew.added, none.enableNew.present], [[], []]);
  assert.equal(JSON.parse((await s.sync({ json: true })).out).enableNew, undefined, 'without the flag the output has no enableNew');
});

test('--enable-new is refused for an action other than sync', SKIP, async () => {
  const s = setup('doflow-enable-new-usage-');
  const out = await s.sync({ action: 'list', enableNew: true });
  assert.equal(out.code, 2);
  assert.match(out.err, /--enable-new applies to --action sync only/);
});

test('a settings refusal writes nothing, prints the config set command that would do it, and still exits 0', SKIP, async () => {
  const full = Array.from({ length: 64 }, (_, i) => `existing-${i}`);
  const s = setup('doflow-enable-new-refused-', { 'storage.prune': 'off', 'models.enabled': full });
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  const before = s.settings();
  const out = await s.sync({ enableNew: true }, { opencode: 'p/old\np/fresh\n' });
  assert.equal(out.code, 0);
  assert.match(out.out, /--enable-new: nothing was written \(items: .*64/);
  assert.match(out.out, /To add them yourself: doflow config set models\.enabled '\["existing-0",/);
  assert.match(out.out, /"p\/fresh"\]' --layer user/);
  assert.equal(s.settings(), before);
});

test('a user settings file that cannot be read as a layer is not touched and no command is printed that could drop its entries', SKIP, async () => {
  const s = setup('doflow-enable-new-broken-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  fs.writeFileSync(s.settingsFile, '{ not json');
  const out = await s.sync({ enableNew: true }, { opencode: 'p/old\np/fresh\n' });
  assert.equal(out.code, 0);
  assert.match(out.out, /--enable-new: nothing was written \(.*settings\.json .*fix or remove it first\)\./);
  assert.match(out.out, /Add these to models\.enabled in your user settings: p\/fresh/);
  assert.doesNotMatch(out.out, /doflow config set/);
  assert.equal(s.settings(), '{ not json');
});

test('a worker session never widens models.enabled', SKIP, async () => {
  const s = setup('doflow-enable-new-worker-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  const before = s.settings();
  const out = await s.sync({ enableNew: true, env: { ...s.env, DOFLOW_SESSION_ROLE: 'worker' } }, { opencode: 'p/old\np/fresh\n' });
  assert.equal(out.code, 0);
  assert.match(out.out, /not run from a worker session/);
  assert.equal(s.settings(), before);
});

test('a listing that failed adds nothing and keeps the stale list', SKIP, async () => {
  const s = setup('doflow-enable-new-failed-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  const before = s.settings();
  let out = '';
  const log = console.log;
  console.log = (msg: any) => { out += `${msg}\n`; };
  try {
    const code = await handleModelsCommand({ action: 'sync', actionGiven: true, harness: 'opencode', enableNew: true, projectRoot: s.project, env: s.env, interactive: false, syncOptions: { listExecImpl: async () => { throw new Error('offline'); } } });
    assert.equal(code, 0);
  } finally { console.log = log; }
  assert.match(out, /model list not refreshed/);
  assert.match(out, /--enable-new: nothing pending; models\.enabled is unchanged/);
  assert.equal(s.settings(), before);
  assert.equal(readCatalogue(s.project).harnesses.opencode.modelList.stale, true);
});

test('a model reported new stays pending over a sync that finds nothing new, until --enable-new enables it', SKIP, async () => {
  const s = setup('doflow-enable-new-pending-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  assert.deepEqual(readCatalogue(s.project).harnesses.opencode.changes.pending, [], 'a first sync has nothing pending');
  const found = await s.sync({}, { opencode: 'p/old\np/fresh\n' });
  assert.match(found.out, /opencode: 1 model not yet enabled \(p\/fresh\)\. Run: doflow models --action sync --harness opencode --enable-new/);
  const quiet = await s.sync({});
  assert.equal(readCatalogue(s.project).harnesses.opencode.changes.new.length, 0, 'changes.new keeps its meaning: since the previous sync');
  assert.deepEqual(readCatalogue(s.project).harnesses.opencode.changes.pending, ['p/fresh']);
  assert.match(quiet.out, /opencode: 1 model not yet enabled \(p\/fresh\)/);
  assert.equal(enabledOf(s), undefined);
  const enabled = await s.sync({ enableNew: true });
  assert.match(enabled.out, /--enable-new: added to models.enabled \(user layer, .*settings\.json\): p\/fresh\n/);
  assert.deepEqual(enabledOf(s), ['p/fresh']);
  assert.deepEqual(readCatalogue(s.project).harnesses.opencode.changes.pending, [], 'enabled, so no longer pending');
  const written = s.settings();
  const again = await s.sync({ enableNew: true, json: true });
  assert.deepEqual([JSON.parse(again.out).enableNew.added, JSON.parse(again.out).enableNew.present], [[], []]);
  assert.equal(s.settings(), written, 'a second --enable-new adds nothing');
});

test('models list tells which models are still pending and what enables them, and drops the ones already enabled', SKIP, async () => {
  const s = setup('doflow-enable-new-list-', { 'storage.prune': 'off', 'models.enabled': ['agy-fresh'] });
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  await s.sync({}, { opencode: 'p/old\np/fresh\n', agy: 'agy-old\tOld\nagy-fresh\tFresh\n' });
  const out = await s.sync({ action: 'list' });
  assert.match(out.out, /\nopencode: 1 model not yet enabled \(p\/fresh\)\. Run: doflow models --action sync --harness opencode --enable-new\n/);
  assert.doesNotMatch(out.out, /agy-fresh\)/);
});

test('a pending model that is no longer offered is dropped', SKIP, async () => {
  const s = setup('doflow-enable-new-gone-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  await s.sync({}, { opencode: 'p/old\np/fresh\n' });
  assert.deepEqual(readCatalogue(s.project).harnesses.opencode.changes.pending, ['p/fresh']);
  await s.sync({}, { opencode: 'p/old\n' });
  assert.deepEqual(readCatalogue(s.project).harnesses.opencode.changes.pending, []);
  const out = await s.sync({ enableNew: true });
  assert.match(out.out, /--enable-new: nothing pending/);
  assert.equal(enabledOf(s), undefined);
});

test('a failed listing keeps what was pending, and --enable-new then enables it', SKIP, async () => {
  const s = setup('doflow-enable-new-failed-keeps-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  await s.sync({}, { opencode: 'p/old\np/fresh\n' });
  const failing = (extra: any) => handleModelsCommand({ action: 'sync', actionGiven: true, harness: 'opencode', projectRoot: s.project, env: s.env, interactive: false, syncOptions: { listExecImpl: async () => { throw new Error('offline'); } }, ...extra });
  const log = console.log;
  console.log = () => {};
  try { assert.equal(await failing({}), 0); } finally { console.log = log; }
  const kept = readCatalogue(s.project).harnesses.opencode;
  assert.equal(kept.modelList.stale, true);
  assert.deepEqual([kept.changes.new, kept.changes.pending], [[], ['p/fresh']]);
  console.log = () => {};
  try { assert.equal(await failing({ enableNew: true }), 0); } finally { console.log = log; }
  assert.deepEqual(enabledOf(s), ['p/fresh']);
});

test('a refused write keeps the models pending, and they are enabled once the setting can be written', SKIP, async () => {
  const full = Array.from({ length: 64 }, (_, i) => `existing-${i}`);
  const s = setup('doflow-enable-new-refused-keeps-', { 'storage.prune': 'off', 'models.enabled': full });
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  await s.sync({}, { opencode: 'p/old\np/fresh\n' });
  const refused = await s.sync({ enableNew: true });
  assert.match(refused.out, /nothing was written/);
  assert.deepEqual(readCatalogue(s.project).harnesses.opencode.changes.pending, ['p/fresh']);
  fs.writeFileSync(s.settingsFile, `${JSON.stringify({ schema: 1, 'storage.prune': 'off', 'models.enabled': ['kept'] }, null, 2)}\n`);
  await s.sync({ enableNew: true });
  assert.deepEqual(enabledOf(s), ['kept', 'p/fresh']);
  assert.deepEqual(readCatalogue(s.project).harnesses.opencode.changes.pending, []);
});

test('an id two harnesses share is added once and is not also reported as present', SKIP, () => {
  const s = setup('doflow-enable-new-shared-');
  const bare = { provider: { status: 'unsupported' } };
  const result = enableNewModels({ models: [{ id: 'shared-id', worker: bare }, { id: 'shared-id', worker: bare }, { id: 'other-id', worker: bare }], env: s.env, projectRoot: s.project });
  assert.equal(result.ok, true);
  assert.deepEqual([result.added, result.present], [['shared-id', 'other-id'], []]);
  assert.deepEqual(enabledOf(s), ['shared-id', 'other-id']);
  const again = enableNewModels({ models: [{ id: 'shared-id', worker: bare }, { id: 'shared-id', worker: bare }], env: s.env, projectRoot: s.project });
  assert.deepEqual([again.added, again.present], [[], ['shared-id']], 'a second run finds it present, once');
});

test('--enable-new on one harness leaves the other harness pending models pending, and list still suggests them', SKIP, async () => {
  const s = setup('doflow-enable-new-other-pending-');
  await s.sync({}, { opencode: 'p/old\n', agy: 'agy-old\tOld\n' });
  await s.sync({}, { opencode: 'p/old\np/fresh\n', agy: 'agy-old\tOld\nagy-new\tNew\n' });
  const out = await s.sync({ enableNew: true, harness: 'antigravity' });
  assert.equal(out.code, 0);
  assert.deepEqual(enabledOf(s), ['agy-new']);
  const catalogue = readCatalogue(s.project);
  assert.deepEqual(catalogue.harnesses.antigravity.changes.pending, [], 'the synced harness is cleared');
  assert.deepEqual(catalogue.harnesses.opencode.changes.pending, ['p/fresh'], 'the other harness keeps its pending model');
  const listed = await s.sync({ action: 'list' });
  assert.match(listed.out, /opencode: 1 model not yet enabled \(p\/fresh\)\. Run: doflow models --action sync --harness opencode --enable-new/);
  assert.doesNotMatch(listed.out, /agy-new.*Run: doflow/);
});
