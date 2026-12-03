'use strict';
// 182 `detectNewModels`: before a sync, what a harness's model list has gained or lost since the catalogue entry, read without a
// process and without the network, and the age of a command source's entry. A fabricated registry (no vendor named), a scratch
// home and PATH, and the child-process APIs replaced by counters: nothing real runs and no real home is read.

const test = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { suiteTempDir } = require('../../helper/tmp.ts');
const { detectNewModels, COMMAND_STALE_DAYS } = require('../../../src/runtime/models/detect-new.ts');
const { suggestionLine } = require('../../../src/runtime/models/suggest-text.ts');

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2030, 0, 15);
const FILE_RECIPE = { status: 'supported', file: '~/.fake/models.json', parse: 'json-array-field', path: 'models', idKey: 'slug', nameKey: 'name', filter: { key: 'visibility', equals: 'list' } };

const worker = (binary: string, modelList: any) => ({ cli: { binary, versionArgv: ['--version'] }, modelList });
const registryOf = (...workers: Array<[string, any]>) => ({ harnesses: workers.map(([id, w]) => ({ id, worker: w })) });
const entry = (models: string[], extra: any = {}) => ({ harnessId: 'x', installed: true, offeredModels: models.map((id) => ({ id })), modelList: { status: 'listed' }, lastSyncedAt: new Date(NOW - DAY).toISOString(), ...extra });
const catalogueOf = (entries: Record<string, any>) => ({ version: 1, syncedAt: '', harnesses: entries });

/** A scratch home, a scratch PATH with an executable file for each of `binaries`, and the project folder. */
function scratch(binaries: string[] = ['filebin', 'staticbin', 'cmdbin']) {
  const dir = suiteTempDir('doflow-detect-new-');
  const home = path.join(dir, 'home');
  const bin = path.join(dir, 'bin');
  const project = path.join(dir, 'project');
  for (const folder of [home, bin, project, path.join(home, '.fake')]) fs.mkdirSync(folder, { recursive: true });
  for (const name of binaries) fs.writeFileSync(path.join(bin, name), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const writeCache = (rows: any[]) => fs.writeFileSync(path.join(home, '.fake', 'models.json'), JSON.stringify({ models: rows }));
  return { dir, home, project, env: { PATH: bin, HOME: home }, writeCache };
}

const registry = registryOf(['filefake', worker('filebin', FILE_RECIPE)], ['staticfake', worker('staticbin', { status: 'supported', static: [{ id: 'one' }, { id: 'two' }] })], ['cmdfake', worker('cmdbin', { status: 'supported', argv: ['models'], parse: 'lines' })]);
const run = (s: any, catalogue: any, extra: any = {}) => detectNewModels({ registry, catalogue, env: s.env, homeDir: s.home, projectRoot: s.project, now: NOW, ...extra });
const only = (id: string, e: any) => catalogueOf({ [id]: e });

test('a file source that gained a model is detected with the exact suggestion, and enabling is offered', () => {
  const s = scratch();
  s.writeCache([{ slug: 'old-a', visibility: 'list' }, { slug: 'new-b', visibility: 'list' }, { slug: 'new-c', visibility: 'list' }]);
  const found = run(s, only('filefake', entry(['old-a'])));
  assert.deepEqual(found, [{ harness: 'filefake', new: ['new-b', 'new-c'], removed: [], toEnable: ['new-b', 'new-c'] }]);
  assert.equal(suggestionLine(found[0]), 'filefake: 2 models not in your catalogue (new-b, new-c). Run: doflow models --action sync --harness filefake (add --enable-new to also allow them)');
});

test('--enable-new is offered only for the models models.enabled does not already match', () => {
  const s = scratch();
  s.writeCache([{ slug: 'old-a', visibility: 'list' }, { slug: 'new-b', visibility: 'list' }]);
  const all = run(s, only('filefake', entry(['old-a'])), { allowed: ['new-b'] });
  assert.deepEqual(all, [{ harness: 'filefake', new: ['new-b'], removed: [], toEnable: [] }]);
  assert.equal(suggestionLine(all[0]), 'filefake: 1 model not in your catalogue (new-b). Run: doflow models --action sync --harness filefake');
});

test('a model the file marks hidden gives no detection, and neither does an unchanged list', () => {
  const s = scratch();
  s.writeCache([{ slug: 'old-a', visibility: 'list' }, { slug: 'hidden-z', visibility: 'hide' }]);
  assert.deepEqual(run(s, only('filefake', entry(['old-a']))), []);
  s.writeCache([{ slug: 'old-a', visibility: 'list' }]);
  assert.deepEqual(run(s, only('filefake', entry(['old-a']))), []);
});

test('a model the file no longer lists is reported as removed', () => {
  const s = scratch();
  s.writeCache([{ slug: 'old-a', visibility: 'list' }]);
  const found = run(s, only('filefake', entry(['old-a', 'gone-b'])));
  assert.deepEqual(found, [{ harness: 'filefake', new: [], removed: ['gone-b'], toEnable: [] }]);
  assert.equal(suggestionLine(found[0]), 'filefake: 1 model no longer listed (gone-b). Run: doflow models --action sync --harness filefake');
});

test('a fixed list is compared too', () => {
  const s = scratch();
  assert.deepEqual(run(s, only('staticfake', entry(['one']))), [{ harness: 'staticfake', new: ['two'], removed: [], toEnable: ['two'] }]);
  assert.deepEqual(run(s, only('staticfake', entry(['one', 'two']))), []);
});

test('a harness never synced, not on PATH, with no baseline, an unreadable file or an escaping path gives nothing and no error', () => {
  const s = scratch();
  s.writeCache([{ slug: 'new-b', visibility: 'list' }]);
  assert.deepEqual(run(s, null), [], 'no catalogue');
  assert.deepEqual(run(s, catalogueOf({})), [], 'never synced');
  assert.deepEqual(run(s, only('filefake', entry([]))), [], 'an empty baseline');
  assert.deepEqual(run(s, only('filefake', entry(['x'], { modelList: { status: 'none-recorded' } }))), [], 'a none-recorded entry');
  assert.deepEqual(run({ ...s, env: { PATH: path.join(s.dir, 'empty'), HOME: s.home } }, only('filefake', entry(['old-a']))), [], 'not installed');
  fs.writeFileSync(path.join(s.home, '.fake', 'models.json'), '{not json');
  assert.deepEqual(run(s, only('filefake', entry(['old-a']))), [], 'a file that is not JSON');
  fs.rmSync(path.join(s.home, '.fake', 'models.json'));
  assert.deepEqual(run(s, only('filefake', entry(['old-a']))), [], 'a file that is missing');
  // A file that is a symbolic link leaving the home is refused as the listing refuses it.
  const outside = path.join(s.dir, 'outside.json');
  fs.writeFileSync(outside, JSON.stringify({ models: [{ slug: 'new-b', visibility: 'list' }] }));
  fs.symlinkSync(outside, path.join(s.home, '.fake', 'models.json'));
  assert.deepEqual(run(s, only('filefake', entry(['old-a']))), [], 'a link out of the home');
});

test('a file over the size cap gives nothing', () => {
  const s = scratch();
  fs.writeFileSync(path.join(s.home, '.fake', 'models.json'), `{"models":[{"slug":"new-b","visibility":"list"}],"pad":"${'x'.repeat(2 * 1024 * 1024 + 1)}"}`);
  assert.deepEqual(run(s, only('filefake', entry(['old-a']))), [], 'over 2 MiB');
  fs.writeFileSync(path.join(s.home, '.fake', 'models.json'), `{"models":[{"slug":"new-b","visibility":"list"}],"pad":"${'x'.repeat(1024 * 1024)}"}`);
  assert.equal(run(s, only('filefake', entry(['old-a']))).length, 1, 'a file under the cap is read');
});

test('a command source is never run: only its age is reported, and only past 7 days', () => {
  const s = scratch();
  const calls: string[] = [];
  const names = ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork'];
  const saved: any = {};
  for (const name of names) { saved[name] = childProcess[name]; childProcess[name] = (...args: any[]) => { calls.push(`${name} ${String(args[0])}`); throw new Error('no process may start'); }; }
  try {
    assert.equal(COMMAND_STALE_DAYS, 7);
    const at = (days: number) => only('cmdfake', entry(['m'], { lastSyncedAt: new Date(NOW - days * DAY).toISOString() }));
    assert.deepEqual(run(s, at(12)), [{ harness: 'cmdfake', ageDays: 12 }]);
    assert.deepEqual(run(s, at(7)), [], 'exactly 7 days is not older than 7 days');
    assert.deepEqual(run(s, at(3)), []);
    assert.deepEqual(run(s, only('cmdfake', entry(['m'], { lastSyncedAt: 'not a date' }))), []);
    assert.deepEqual(run({ ...s, env: { PATH: path.join(s.dir, 'empty'), HOME: s.home } }, at(12)), [], 'not installed');
    assert.deepEqual(run(s, only('cmdfake', entry([], { lastSyncedAt: new Date(NOW - 12 * DAY).toISOString() }))), [], 'never listed');
    assert.equal(suggestionLine({ harness: 'cmdfake', ageDays: 12 }), 'cmdfake: last synced 12 days ago; run: doflow models --action sync --harness cmdfake');
  } finally {
    for (const name of names) childProcess[name] = saved[name];
  }
  assert.deepEqual(calls, [], 'no child process API was called');
});

test('detection writes nothing', () => {
  const s = scratch();
  s.writeCache([{ slug: 'old-a', visibility: 'list' }, { slug: 'new-b', visibility: 'list' }]);
  const snapshot = (dir: string): string[] => fs.readdirSync(dir, { recursive: true }).map(String).sort().map((name: string) => {
    const stat = fs.statSync(path.join(dir, name));
    return `${name}:${stat.isFile() ? fs.readFileSync(path.join(dir, name), 'utf8') : 'dir'}`;
  });
  const before = [snapshot(s.home), snapshot(s.project)];
  const catalogue = only('filefake', entry(['old-a']));
  const held = JSON.stringify(catalogue);
  run(s, catalogue);
  assert.deepEqual([snapshot(s.home), snapshot(s.project)], before);
  assert.equal(JSON.stringify(catalogue), held, 'the catalogue passed in is not changed');
});

test('the lists name at most eight ids', () => {
  const keys = Array.from({ length: 11 }, (_, i) => `m${i}`);
  assert.equal(suggestionLine({ harness: 'h', new: keys, removed: [], toEnable: [] }), `h: 11 models not in your catalogue (${keys.slice(0, 8).join(', ')}, and 3 more). Run: doflow models --action sync --harness h`);
});
