'use strict';
// 182 detection before a sync, through the verbs: `models --action list` (text and --json) and `doctor` say that a harness's model
// list has moved on from the catalogue, and how to sync, without running a harness CLI. A scratch HOME and PATH with fake CLIs
// that are never started, and the child-process APIs and the listing seams replaced by counters.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { makeFifo, unblockAfter } = require('../helper/fifo.ts');
const { createScratch, childEnv } = require('../helper/scratch-env.ts');
const { linkBin } = require('../helper/fake-harness-cli.ts');
const { handleModelsCommand } = require('../../src/runtime/models/command.ts');
const { writeCatalogue } = require('../../src/runtime/models/catalogue.ts');
const { workerPoolDoctorView, handleDoctorCommand } = require('../../src/runtime/health.ts');

const SKIP = { skip: process.platform === 'win32' && 'the fake CLIs are linked by symlink on POSIX' };
const DAY = 24 * 60 * 60 * 1000;

/** codex's cache lists `listed` ids as visible and `hidden` ids as hidden; the catalogue holds `held` for codex and an `agy` entry last synced `agyDays` ago. */
function setup(prefix: string, { listed, hidden = [], held, agyDays = 1, settings = {} }: { listed: string[]; hidden?: string[]; held: string[]; agyDays?: number; settings?: any }) {
  const scratch = createScratch(prefix);
  const env = childEnv(scratch, { PATH: linkBin(path.join(scratch.dir, 'bin'), ['codex', 'agy']) });
  const project = path.join(scratch.dir, 'project');
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(path.join(scratch.home, '.codex'), { recursive: true });
  const rows = [...listed.map((slug) => ({ slug, display_name: slug, visibility: 'list' })), ...hidden.map((slug) => ({ slug, display_name: slug, visibility: 'hide' }))];
  fs.writeFileSync(path.join(scratch.home, '.codex', 'models_cache.json'), JSON.stringify({ models: rows }));
  if (Object.keys(settings).length) fs.writeFileSync(path.join(scratch.xdg, 'doflow', 'settings.json'), `${JSON.stringify({ schema: 1, 'storage.prune': 'off', ...settings })}\n`);
  const entry = (id: string, binary: string, models: string[], at: number) => ({ harnessId: id, binary, installed: true, version: '1.0.0', detectedMode: 'unverified', derivedBilling: 'unknown', offeredModels: models.map((m) => ({ id: m })), modelList: { status: 'listed', source: id === 'codex' ? 'file' : 'command' }, lastSyncedAt: new Date(at).toISOString() });
  writeCatalogue({ version: 1, syncedAt: new Date().toISOString(), harnesses: { codex: entry('codex', 'codex', held, Date.now()), antigravity: entry('antigravity', 'agy', ['agy-m'], Date.now() - agyDays * DAY) } }, project);
  return { scratch, env, project };
}

/** Runs `fn` with console output captured and every child-process API counted (and refused). */
async function captured(fn: () => Promise<any>) {
  let out = '';
  const log = console.log;
  console.log = (msg: any = '') => { out += `${msg}\n`; };
  const calls: string[] = [];
  const names = ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork'];
  const saved: any = {};
  for (const name of names) { saved[name] = childProcess[name]; childProcess[name] = (...args: any[]) => { calls.push(`${name} ${String(args[0])}`); throw new Error('no process may start'); }; }
  try { const code = await fn(); return { code, out, calls }; } finally {
    console.log = log;
    for (const name of names) childProcess[name] = saved[name];
  }
}

function list(s: any, json = false) {
  const execCalls: string[] = [];
  const seam = async (file: string) => { execCalls.push(file); return ''; };
  return captured(() => handleModelsCommand({ action: 'list', actionGiven: true, json, projectRoot: s.project, env: s.env, interactive: false, syncOptions: { listExecImpl: seam, execFileImpl: (file: string) => { execCalls.push(file); } } })).then((res) => ({ ...res, execCalls }));
}

test('list suggests the sync for a model the harness has that the catalogue lacks, and --enable-new only when it would enable', SKIP, async () => {
  const s = setup('doflow-detect-list-', { listed: ['gpt-a', 'gpt-x', 'gpt-y'], hidden: ['gpt-hidden'], held: ['gpt-a'] });
  const res = await list(s);
  assert.equal(res.code, 0);
  assert.match(res.out, /\ncodex: 2 models not in your catalogue \(gpt-x, gpt-y\)\. Run: doflow models --action sync --harness codex \(add --enable-new to also allow them\)\n/);
  assert.equal((res.out.match(/--enable-new/g) ?? []).length, 1, 'the enable step is worded once');
  assert.doesNotMatch(res.out, /gpt-hidden/);
  assert.deepEqual(res.calls, [], 'no child process started');
  assert.deepEqual(res.execCalls, [], 'the listing seams were not called');
});

test('list leaves out the enable step for models models.enabled already matches', SKIP, async () => {
  const s = setup('doflow-detect-list-enabled-', { listed: ['gpt-a', 'gpt-x'], held: ['gpt-a'], settings: { 'models.enabled': ['gpt-x'] } });
  const res = await list(s);
  assert.match(res.out, /\ncodex: 1 model not in your catalogue \(gpt-x\)\. Run: doflow models --action sync --harness codex\n/);
  assert.doesNotMatch(res.out, /--enable-new/);
});

test('list says nothing for an unchanged list or a hidden model, and nothing for a command source under 7 days', SKIP, async () => {
  const s = setup('doflow-detect-list-quiet-', { listed: ['gpt-a'], hidden: ['gpt-hidden'], held: ['gpt-a'], agyDays: 3 });
  const res = await list(s);
  assert.doesNotMatch(res.out, /not in your catalogue|no longer listed|last synced/);
  assert.deepEqual(JSON.parse((await list(s, true)).out).detected, []);
});

test('list reports an old command-source entry by its age and never runs the command', SKIP, async () => {
  const s = setup('doflow-detect-list-age-', { listed: ['gpt-a'], held: ['gpt-a'], agyDays: 12 });
  const res = await list(s);
  assert.match(res.out, /\nantigravity: last synced 12 days ago; run: doflow models --action sync --harness antigravity\n/);
  assert.deepEqual(res.calls, []);
  assert.deepEqual(res.execCalls, [], 'the exec seam was never called');
});

test('list --json carries the same findings under detected', SKIP, async () => {
  const s = setup('doflow-detect-list-json-', { listed: ['gpt-a', 'gpt-x'], held: ['gpt-a'], agyDays: 12 });
  const json = JSON.parse((await list(s, true)).out);
  assert.deepEqual(json.detected, [
    { harness: 'codex', new: ['gpt-x'], removed: [], toEnable: ['gpt-x'] },
    { harness: 'antigravity', ageDays: 12 },
  ]);
  for (const key of ['primary', 'bindings', 'harnesses', 'models']) assert.ok(key in json, `${key} is still there`);
});

test('after a sync reports a model new, the post-sync hint and list word it as the detection does', SKIP, async () => {
  const s = setup('doflow-detect-wording-', { listed: ['gpt-a'], held: ['gpt-a'] });
  writeCatalogue({ version: 1, syncedAt: new Date().toISOString(), harnesses: { codex: { harnessId: 'codex', binary: 'codex', installed: true, version: null, detectedMode: 'unverified', derivedBilling: 'unknown', offeredModels: [{ id: 'gpt-a' }, { id: 'gpt-p' }], modelList: { status: 'listed', source: 'file' }, changes: { new: ['gpt-p'], removed: [], at: new Date().toISOString(), pending: ['gpt-p'] }, lastSyncedAt: new Date().toISOString() } } }, s.project);
  const res = await list(s);
  assert.match(res.out, /\ncodex: 1 model not yet enabled \(gpt-p\)\. Run: doflow models --action sync --harness codex --enable-new\n/);
});

test('doctor prints one extra line under Models, adds no finding and does not change the exit code', SKIP, async () => {
  const quiet = setup('doflow-detect-doctor-quiet-', { listed: ['gpt-a'], held: ['gpt-a'] });
  const loud = setup('doflow-detect-doctor-loud-', { listed: ['gpt-a', 'gpt-x'], held: ['gpt-a'], agyDays: 12 });
  const doctor = (s: any, json = false) => captured(() => handleDoctorCommand({ projectRoot: s.project, json, env: s.env }));
  // The calls counted here are doctor's own provider probes; the models check starts none (checked on the view below).
  const base = await doctor(quiet);
  const withDetection = await doctor(loud);
  assert.equal(withDetection.code, base.code, 'the exit code is the same with a detection present');
  const lines = withDetection.out.split('\n');
  const at = lines.findIndex((line: string) => /^ {2}Models: /.test(line));
  assert.ok(at >= 0);
  assert.equal(lines[at + 1], '  Detected: codex: 1 model not in your catalogue (gpt-x). Run: doflow models --action sync --harness codex (add --enable-new to also allow them) | antigravity: last synced 12 days ago; run: doflow models --action sync --harness antigravity');
  assert.doesNotMatch(base.out, /Detected:/);
  assert.equal(lines.filter((line: string) => line.startsWith('  Detected:')).length, 1, 'one extra line');
  const json = JSON.parse((await doctor(loud, true)).out);
  assert.deepEqual(json.workerPool.models.detected, [{ harness: 'codex', new: ['gpt-x'], removed: [], toEnable: ['gpt-x'] }, { harness: 'antigravity', ageDays: 12 }]);
  const quietJson = JSON.parse((await doctor(quiet, true)).out);
  assert.ok(Array.isArray(json.findings));
  assert.deepEqual(json.findings.map((f: any) => f.kind), quietJson.findings.map((f: any) => f.kind), 'the same findings with and without a detection');
  assert.deepEqual(quietJson.workerPool.models.detected, []);
});

test('the doctor models view reads a file and starts no process', SKIP, async () => {
  const s = setup('doflow-detect-doctor-view-', { listed: ['gpt-a', 'gpt-x'], held: ['gpt-a'], agyDays: 12 });
  const res = await captured(async () => workerPoolDoctorView({ projectRoot: s.project, env: s.env }));
  assert.deepEqual(res.calls, []);
});

test('a FIFO at the file-source path neither blocks list nor doctor, and detects nothing for it', SKIP, async (t: any) => {
  const s = setup('doflow-detect-fifo-', { listed: ['gpt-a', 'gpt-x'], held: ['gpt-a'] });
  if (!makeFifo(path.join(s.scratch.home, '.codex', 'models_cache.json'))) return t.skip('mkfifo is not available');
  const stop = unblockAfter(path.join(s.scratch.home, '.codex', 'models_cache.json'), 2000);
  const started = Date.now();
  try {
    const res = await list(s);
    const doctorView = await captured(async () => workerPoolDoctorView({ projectRoot: s.project, env: s.env }));
    assert.ok(Date.now() - started < 1500, 'a read waited for a writer on the FIFO');
    assert.equal(res.code, 0);
    assert.doesNotMatch(res.out, /gpt-x|codex: \d+ models? not in your catalogue/);
    assert.deepEqual(doctorView.code.models.detected, [], 'doctor detects nothing for the unreadable source');
  } finally { await stop(); }
});
