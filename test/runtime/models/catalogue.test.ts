'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { suiteTempDir } = require('../../helper/tmp.ts');

const {
  readCatalogue,
  writeCatalogue,
  syncHarness,
  syncAllHarnesses,
  getProjectCataloguePath,
  getUserCataloguePath,
  diffOffered,
  modelKey,
} = require('../../../src/runtime/models/catalogue.ts');
import type { ObservedCatalogue } from '../../../src/runtime/models/catalogue.ts';

function createTempDir(prefix: string): string {
  return suiteTempDir(`doflow-test-${prefix}-`);
}

test('Slice A: catalogue path resolution', () => {
  const tmpProject = createTempDir('proj');
  const tmpHome = createTempDir('home');

  try {
    const projExpected = path.join(tmpProject, '.doflow', 'state', 'models', 'catalogue.json');
    assert.equal(getProjectCataloguePath(tmpProject), projExpected);

    const userExpected = path.join(tmpHome, '.config', 'doflow', 'state', 'models-observed.json');
    assert.equal(getUserCataloguePath(tmpHome), userExpected);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('Slice A: writeCatalogue writes atomically and readCatalogue reads from project root', () => {
  const tmpProject = createTempDir('proj');

  try {
    const catalogue: ObservedCatalogue = {
      version: 1,
      syncedAt: '2026-10-25T12:00:00.000Z',
      harnesses: {
        claude: {
          harnessId: 'claude',
          binary: 'claude',
          installed: true,
          version: '1.0.0',
          detectedMode: 'subscription',
          derivedBilling: 'free',
          offeredModels: [{ id: 'claude-3-7-sonnet', displayName: 'Claude 3.7 Sonnet', family: 'claude' }],
          modelList: { status: 'listed' },
          lastSyncedAt: '2026-10-25T12:00:00.000Z',
        },
      },
    };

    writeCatalogue(catalogue, tmpProject);

    const targetFile = getProjectCataloguePath(tmpProject);
    assert.ok(fs.existsSync(targetFile), 'target file should exist');

    const read = readCatalogue(tmpProject);
    assert.deepEqual(read, catalogue);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test('Slice A: readCatalogue falls back to user cache when project file is absent', () => {
  const tmpProject = createTempDir('proj-empty');
  const tmpHome = createTempDir('home');

  try {
    const catalogue: ObservedCatalogue = {
      version: 1,
      syncedAt: '2026-10-25T12:00:00.000Z',
      harnesses: {},
    };

    const userPath = getUserCataloguePath(tmpHome);
    fs.mkdirSync(path.dirname(userPath), { recursive: true });
    fs.writeFileSync(userPath, JSON.stringify(catalogue, null, 2), 'utf8');

    // Read with projectRoot where project catalogue does not exist
    const read = readCatalogue(tmpProject, { homeDir: tmpHome });
    assert.deepEqual(read, catalogue);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('Slice A: readCatalogue handles corrupt file fail-safe by moving it aside and returning null', () => {
  const tmpProject = createTempDir('proj-corrupt');

  try {
    const targetFile = getProjectCataloguePath(tmpProject);
    fs.mkdirSync(path.dirname(targetFile), { recursive: true });
    fs.writeFileSync(targetFile, 'NOT_VALID_JSON{', 'utf8');

    const read = readCatalogue(tmpProject);
    assert.equal(read, null);

    // Target file should have been moved aside
    assert.equal(fs.existsSync(targetFile), false, 'corrupt file should be moved aside');

    const dirFiles = fs.readdirSync(path.dirname(targetFile));
    const corruptBackup = dirFiles.find((f: string) => f.startsWith('catalogue.json.corrupt-'));
    assert.ok(corruptBackup, 'corrupt backup file should exist');
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test('Slice A: readCatalogue drops the login fields an entry written before row 172 carries', () => {
  const tmpProject = createTempDir('proj-old');
  try {
    const file = getProjectCataloguePath(tmpProject);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const entry = { harnessId: 'claude', binary: 'claude', installed: true, version: '1', detectedMode: 'subscription', derivedBilling: 'free', offeredModels: [], modelList: { status: 'none-recorded', reason: 'x' }, lastSyncedAt: '2026-10-25T12:00:00.000Z' };
    fs.writeFileSync(file, JSON.stringify({ version: 1, syncedAt: '2026-10-25T12:00:00.000Z', harnesses: { claude: { ...entry, loginState: 'logged-in', reloginHint: 'claude login', loginCheck: 'probe' } } }));
    assert.deepEqual(readCatalogue(tmpProject).harnesses.claude, entry);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test('Slice A: syncHarness and syncAllHarnesses against a fake claude on a scratch PATH', { skip: process.platform === 'win32' && 'the fake CLI is linked by symlink on POSIX' }, async () => {
  const { createScratch, childEnv } = require('../../helper/scratch-env.ts');
  const { linkBin, writeScenario, readLog } = require('../../helper/fake-harness-cli.ts');
  const { loadRegistry } = require('../../../src/registry/index.ts');
  const scratch = createScratch('doflow-catalogue-sync-');
  const log = path.join(scratch.dir, 'log.jsonl');
  const scenario = { byArgv: [
    { argv: ['--version'], steps: [{ print: 'mock-tool 2.1.0' }, { exit: 0 }] },
    { argv: ['auth', 'status', '--json'], steps: [{ print: JSON.stringify({ loggedIn: true, authMethod: 'api_key' }) }, { exit: 0 }] },
  ] };
  const env = childEnv(scratch, { PATH: linkBin(path.join(scratch.dir, 'bin'), ['fake-claude']), FAKE_HARNESS_SCENARIO: writeScenario(scratch.dir, scenario), FAKE_HARNESS_LOG: log });
  const registry = structuredClone(loadRegistry({ repoRoot: path.resolve(__dirname, '..', '..', '..') }));
  const claude = registry.harnesses.find((h: any) => h.id === 'claude');
  claude.worker.cli = { ...claude.worker.cli, binary: 'fake-claude' };
  const tmpProject = createTempDir('proj-sync');
  const NO_PACKAGES = { packages: [], stateRead: { state: {} }, grants: { grants: [] } };

  try {
    const result = await syncHarness('claude', { projectRoot: tmpProject, env, registry, view: NO_PACKAGES });
    assert.deepEqual([result.harnessId, result.binary, result.installed, result.version], ['claude', 'fake-claude', true, '2.1.0']);
    assert.deepEqual([result.detectedMode, result.derivedBilling], ['api-key', 'metered']);
    assert.equal('loginState' in result, false);

    const catalogue = await syncAllHarnesses({ projectRoot: tmpProject, env, registry, view: NO_PACKAGES });
    assert.equal(catalogue.version, 1);
    assert.deepEqual(Object.keys(catalogue.harnesses).sort(), registry.harnesses.map((h: any) => h.id).sort());
    for (const [id, h] of Object.entries<any>(catalogue.harnesses)) {
      if (id !== 'claude') assert.deepEqual([h.installed, h.version, h.detectedMode], [false, null, 'unverified'], id);
    }
    assert.deepEqual(readLog(log).map((entry: any) => entry.argv), [['--version'], ['auth', 'status', '--json'], ['--version'], ['auth', 'status', '--json']]);

    // Verify it was written to disk
    const onDisk = readCatalogue(tmpProject);
    assert.deepEqual(onDisk, catalogue);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

/** A scratch HOME and config home; `bin` names the fake binaries on PATH; a registry whose claude runs `fake-claude`. */
function loginRig(prefix: string, bin: string[], scenario: any = {}) {
  const { createScratch, childEnv } = require('../../helper/scratch-env.ts');
  const { linkBin, writeScenario, readLog } = require('../../helper/fake-harness-cli.ts');
  const { loadRegistry } = require('../../../src/registry/index.ts');
  const scratch = createScratch(prefix);
  const log = path.join(scratch.dir, 'log.jsonl');
  const env = childEnv(scratch, { PATH: linkBin(path.join(scratch.dir, 'bin'), bin), FAKE_HARNESS_SCENARIO: writeScenario(scratch.dir, scenario), FAKE_HARNESS_LOG: log });
  const registry = structuredClone(loadRegistry({ repoRoot: path.resolve(__dirname, '..', '..', '..') }));
  const claude = registry.harnesses.find((h: any) => h.id === 'claude');
  claude.worker.cli = { ...claude.worker.cli, binary: 'fake-claude' };
  const view = { packages: [], stateRead: { state: {} }, grants: { grants: [] } };
  return { scratch, env, registry, worker: claude.worker, view, calls: () => (fs.existsSync(log) ? readLog(log) : []) };
}

const loginStore = () => require('../../../src/runtime/worker/login-store.ts');
const loginOf = (r: any) => require('../../../src/runtime/worker/login.ts').loginAnswerOf({ harness: 'claude', worker: r.worker, record: loginStore().readLoginStore(r.env).harnesses.claude ?? null });

test('172 B-04: sync after a recorded expiry with a ready not-seen answer leaves billing unset and the state expired', { skip: process.platform === 'win32' && 'the fake CLI is linked by symlink on POSIX' }, async () => {
  const r = loginRig('doflow-catalogue-expired-', ['fake-claude'], { byArgv: [
    { argv: ['--version'], steps: [{ print: 'claude 2.1.0' }, { exit: 0 }] },
    { argv: ['auth', 'status', '--json'], steps: [{ print: JSON.stringify({ loggedIn: true, authMethod: 'api_key' }) }, { exit: 0 }] },
  ] });
  const tmpProject = createTempDir('proj-expired');
  try {
    loginStore().recordRunOutcome(r.env, 'claude', { outcome: 'expired', at: new Date(Date.now() - 60000).toISOString(), runId: 'r1' });
    const result = await syncHarness('claude', { projectRoot: tmpProject, env: r.env, registry: r.registry, view: r.view });
    assert.equal(loginStore().readLoginStore(r.env).harnesses.claude.recipe.state, 'logged-in', 'the recipe ran and its answer was recorded');
    assert.equal(loginOf(r).state, 'expired', 'a not-seen recipe does not clear a run\'s expiry (O-3)');
    assert.deepEqual([result.detectedMode, result.derivedBilling], ['unverified', 'unknown']);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test('172 B-05: sync with the binary not on PATH records unknown not-installed, starting no process, over an earlier logged-out', async () => {
  const r = loginRig('doflow-catalogue-missing-', []);
  const tmpProject = createTempDir('proj-missing');
  try {
    const { recipeDigest } = require('../../../src/runtime/worker/login.ts');
    const out = { state: 'logged-out', reason: null, at: new Date(Date.now() - 60000).toISOString(), billing: null, providers: [], checked: 1, listed: 0 };
    loginStore().recordRecipeAnswer(r.env, 'claude', out, recipeDigest(r.worker));
    assert.equal(loginOf(r).state, 'logged-out');
    const result = await syncHarness('claude', { projectRoot: tmpProject, env: r.env, registry: r.registry, view: r.view });
    assert.equal(result.installed, false);
    assert.deepEqual(r.calls(), [], 'no process started');
    assert.deepEqual([loginOf(r).state, loginOf(r).reason, loginOf(r).source], ['unknown', 'not-installed', 'recipe']);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

// ---- 182: what a sync found new or gone since the previous one --------------------------------------------------

const entryOf = (ids: string[], modelList: any = { status: 'listed' }) => ({ offeredModels: ids.map((id) => (id.includes(':') ? { provider: id.split(':')[0], id: id.split(':')[1] } : { id })), modelList });

test('182 diffOffered reports the keys gained and lost, by provider and id, in listing order', () => {
  const previous: any = entryOf(['a', 'b', 'p:x', 'p:y']);
  assert.deepEqual(diffOffered(previous, entryOf(['a', 'c', 'p:x', 'q:x', 'd'])), { new: ['c', 'q/x', 'd'], removed: ['b', 'p/y'] });
  assert.deepEqual(diffOffered(previous, entryOf(['a', 'b', 'p:x', 'p:y'])), { new: [], removed: [] });
  assert.equal(modelKey({ id: 'x', provider: 'p' }), 'p/x');
  assert.equal(modelKey({ id: 'x' }), 'x');
});

test('182 diffOffered reports nothing on a first sync, without a baseline list, or for a listing that did not refresh', () => {
  const next = entryOf(['a', 'b']);
  assert.deepEqual(diffOffered(null, next), { new: [], removed: [] });
  assert.deepEqual(diffOffered(undefined, next), { new: [], removed: [] });
  assert.deepEqual(diffOffered(entryOf([], { status: 'none-recorded' }) as any, next), { new: [], removed: [] });
  assert.deepEqual(diffOffered(entryOf([], { status: 'failed', reason: 'offline' }) as any, next), { new: [], removed: [] });
  assert.deepEqual(diffOffered(entryOf(['a'], { status: 'none-recorded' }) as any, next), { new: [], removed: [] });
  assert.deepEqual(diffOffered({} as any, next), { new: [], removed: [] });
  const previous: any = entryOf(['a', 'z']);
  assert.deepEqual(diffOffered(previous, entryOf(['a'], { status: 'failed', reason: 'offline', stale: true })), { new: [], removed: [] });
  assert.deepEqual(diffOffered(previous, entryOf(['a'], { status: 'listed', stale: true })), { new: [], removed: [] });
  assert.deepEqual(diffOffered(previous, entryOf([], { status: 'none-recorded' })), { new: [], removed: [] });
  assert.deepEqual(diffOffered(entryOf(['a', 'z'], { status: 'failed', reason: 'offline', stale: true }) as any, entryOf(['a', 'n'])), { new: ['n'], removed: ['z'] }, 'a kept stale list is still the baseline');
});

test('182 AC-003 the first sync of a harness reports no new model; a second where one id came and one went reports both; a failed third reports none new', { skip: process.platform === 'win32' && 'the fake CLI is linked by symlink on POSIX' }, async () => {
  const { createScratch, childEnv } = require('../../helper/scratch-env.ts');
  const { linkBin } = require('../../helper/fake-harness-cli.ts');
  const scratch = createScratch('doflow-catalogue-changes-');
  const env = childEnv(scratch, { PATH: linkBin(path.join(scratch.dir, 'bin'), ['opencode']) });
  const project = createTempDir('changes-proj');
  const listing = (out: string | Error) => (_bin: string, args: string[], _opts: any, cb: any) => {
    if (args[0] !== 'models') cb(null, '1.2.3', '');
    else if (out instanceof Error) cb(out, '', '');
    else cb(null, out, '');
  };
  const sync = (out: string | Error) => syncAllHarnesses({ projectRoot: project, homeDir: scratch.home, env, execFileImpl: listing(out) });

  const first = await sync('p/old\np/stays\n');
  assert.deepEqual([first.harnesses.opencode.changes.new, first.harnesses.opencode.changes.removed], [[], []]);
  assert.equal(first.harnesses.opencode.changes.at, first.harnesses.opencode.lastSyncedAt);

  const second = await sync('p/stays\np/fresh\n');
  assert.deepEqual([second.harnesses.opencode.changes.new, second.harnesses.opencode.changes.removed], [['p/fresh'], ['p/old']]);
  assert.deepEqual(readCatalogue(project).harnesses.opencode.changes.new, ['p/fresh'], 'the report is stored on the catalogue entry');

  const third = await sync(new Error('offline'));
  assert.equal(third.harnesses.opencode.modelList.status, 'failed');
  assert.deepEqual([third.harnesses.opencode.changes.new, third.harnesses.opencode.changes.removed, third.harnesses.opencode.changes.pending], [[], [], ['p/fresh']], 'a failed listing reports nothing new and keeps what was pending');
  assert.deepEqual(third.harnesses.opencode.offeredModels.map((m: any) => m.id), ['stays', 'fresh']);

  const fourth = await sync('p/stays\np/fresh\n');
  assert.deepEqual([fourth.harnesses.opencode.changes.new, fourth.harnesses.opencode.changes.removed], [[], []]);
});
