'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tempDir } = require('../helper/tmp.ts');
const { handleModelsCommand } = require('../../src/runtime/models/command.ts');
const { writeCatalogue, readCatalogue } = require('../../src/runtime/models/catalogue.ts');
const { workerPoolDoctorView, handleDoctorCommand } = require('../../src/runtime/health.ts');
const { dispatchRuntimeCommand } = require('../../src/cli/runtime-commands.ts');

function setup(t: any) {
  const root = tempDir(t, 'doflow-models-cmd-');
  const project = path.join(root, 'project');
  const config = path.join(root, 'config');
  const userDoflow = path.join(config, 'doflow');
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(userDoflow, { recursive: true });
  // 172: an empty PATH dir, so a sync never starts a real harness binary.
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin);

  const env = {
    ...process.env,
    PATH: bin,
    HOME: root,
    USERPROFILE: root,
    XDG_CONFIG_HOME: config,
  };
  return { root, project, config, userDoflow, env };
}

test('doflow models --action list returns empty when no catalogue exists', async (t: any) => {
  const { project, env } = setup(t);
  let logged = '';
  const originalLog = console.log;
  console.log = (msg: string) => { logged += msg + '\n'; };

  try {
    const code = await handleModelsCommand({
      action: 'list',
      actionGiven: true,
      json: true,
      projectRoot: project,
      env,
    });
    assert.equal(code, 0);
    const parsed = JSON.parse(logged);
    assert.deepEqual(parsed.models, []);
  } finally {
    console.log = originalLog;
  }
});

test('doflow models --action sync --harness updates single harness in catalogue', async (t: any) => {
  const { project, env } = setup(t);

  const code = await handleModelsCommand({
    action: 'sync',
    actionGiven: true,
    harness: 'claude',
    json: true,
    projectRoot: project,
    env,
  });

  assert.equal(code, 0);
  const cat = readCatalogue(project);
  assert.ok(cat);
  assert.ok(cat.harnesses.claude);
  assert.equal(cat.harnesses.claude.harnessId, 'claude');
});

test('doflow models --action sync rejects unknown harness with usage error', async (t: any) => {
  const { project, env } = setup(t);

  const code = await handleModelsCommand({
    action: 'sync',
    actionGiven: true,
    harness: 'non-existent-harness',
    json: true,
    projectRoot: project,
    env,
  });

  assert.equal(code, 2);
});

test('doflow models --action list reflects enablement from models.enabled', async (t: any) => {
  const { project, userDoflow, env } = setup(t);

  // Write catalogue with two models
  writeCatalogue({
    version: 1,
    syncedAt: new Date().toISOString(),
    harnesses: {
      claude: {
        harnessId: 'claude',
        binary: 'claude',
        installed: true,
        version: '1.0.0',
        detectedMode: 'subscription',
        derivedBilling: 'free',
        offeredModels: [
          { id: 'claude-3-7-sonnet', displayName: 'Claude 3.7 Sonnet', family: 'anthropic' },
          { id: 'claude-3-5-haiku', displayName: 'Claude 3.5 Haiku', family: 'anthropic' },
        ],
        modelList: { status: 'listed' },
        lastSyncedAt: new Date().toISOString(),
      },
    },
  }, project);

  // Configure models.enabled at user layer (allowing both)
  fs.writeFileSync(
    path.join(userDoflow, 'settings.json'),
    JSON.stringify({ 'models.enabled': ['claude-3-7-sonnet', 'claude-3-5-haiku'] }),
    'utf8'
  );

  // Configure models.enabled at project layer (narrowing to only claude-3-7-sonnet)
  const doflowDir = path.join(project, '.doflow');
  fs.mkdirSync(doflowDir, { recursive: true });
  fs.writeFileSync(
    path.join(doflowDir, 'settings.json'),
    JSON.stringify({ 'models.enabled': ['claude-3-7-sonnet'] }),
    'utf8'
  );

  let logged = '';
  const originalLog = console.log;
  console.log = (msg: string) => { logged += msg + '\n'; };

  try {
    const code = await handleModelsCommand({
      action: 'list',
      actionGiven: true,
      json: true,
      projectRoot: project,
      env,
    });
    assert.equal(code, 0);
    // `list --json` is `{ primary, bindings, harnesses, models }`; the observed-model rows are `.models`.
    const parsed = JSON.parse(logged);
    assert.ok(Array.isArray(parsed.harnesses));
    const rows = parsed.models;
    assert.equal(rows.length, 2);
    const m1 = rows.find((r: any) => r.model === 'claude-3-7-sonnet');
    const m2 = rows.find((r: any) => r.model === 'claude-3-5-haiku');
    assert.equal(m1.status, 'enabled');
    assert.equal(m2.status, 'listed');
  } finally {
    console.log = originalLog;
  }
});

test('doflow models --action describe shows metadata and offering harnesses', async (t: any) => {
  const { project, env } = setup(t);

  writeCatalogue({
    version: 1,
    syncedAt: new Date().toISOString(),
    harnesses: {
      claude: {
        harnessId: 'claude',
        binary: 'claude',
        installed: true,
        version: '1.0.0',
        detectedMode: 'subscription',
        derivedBilling: 'free',
        offeredModels: [
          { id: 'claude-3-7-sonnet', displayName: 'Claude 3.7 Sonnet', family: 'anthropic' },
        ],
        modelList: { status: 'listed' },
        lastSyncedAt: new Date().toISOString(),
      },
    },
  }, project);

  let logged = '';
  const originalLog = console.log;
  console.log = (msg: string) => { logged += msg + '\n'; };

  try {
    const code = await handleModelsCommand({
      action: 'describe',
      actionGiven: true,
      model: 'claude-3-7-sonnet',
      json: true,
      projectRoot: project,
      env,
    });
    assert.equal(code, 0);
    const desc = JSON.parse(logged);
    assert.equal(desc.model, 'claude-3-7-sonnet');
    assert.equal(desc.displayName, 'Claude 3.7 Sonnet');
    assert.equal(desc.harnesses.length, 1);
    assert.equal(desc.harnesses[0].harnessId, 'claude');
    // 172: loginState is the harness-login store's answer, not the catalogue entry's old field; nothing is recorded here.
    assert.equal(desc.harnesses[0].loginState, 'unknown');
  } finally {
    console.log = originalLog;
  }
});

test('doflow models --action describe fails for unlisted model', async (t: any) => {
  const { project, env } = setup(t);

  let logged = '';
  const originalLog = console.log;
  console.log = (msg: string) => { logged += msg + '\n'; };

  try {
    const code = await handleModelsCommand({
      action: 'describe',
      actionGiven: true,
      model: 'ghost-model',
      json: true,
      projectRoot: project,
      env,
    });
    assert.equal(code, 1);
    const res = JSON.parse(logged);
    assert.equal(res.error, 'not-found');
  } finally {
    console.log = originalLog;
  }
});

test('doflow models rejects invalid action', async (t: any) => {
  const { project, env } = setup(t);

  const code = await handleModelsCommand({
    action: 'bogus-action',
    actionGiven: true,
    json: true,
    projectRoot: project,
    env,
  });

  assert.equal(code, 2);
});

test('dispatchRuntimeCommand dispatches models verb correctly', async (t: any) => {
  const { project } = setup(t);

  const code = await dispatchRuntimeCommand({
    cmd: 'models',
    action: 'list',
    actionGiven: true,
    json: true,
    positional: [project],
  });

  assert.equal(code, 0);
});

test('workerPoolDoctorView reports unsynced when catalogue is absent', (t: any) => {
  const { project, env } = setup(t);

  const view = workerPoolDoctorView({ projectRoot: project, env });
  assert.equal(view.state, 'unsynced');
  assert.equal(view.models.listedCount, 0);
  assert.ok(Array.isArray(view.harnesses));
  assert.equal(view.harnesses.length, 7);
  for (const h of view.harnesses) {
    // 172 IC-003: the login answer comes from the harness-login store; with no catalogue the binary is not known.
    assert.equal(h.login.state, 'unknown');
    assert.equal(h.synced, false);
    assert.equal('loginState' in h, false);
  }
});

test('workerPoolDoctorView and handleDoctorCommand report worker pool diagnostics', async (t: any) => {
  const { project, env } = setup(t);

  writeCatalogue({
    version: 1,
    syncedAt: new Date().toISOString(),
    harnesses: {
      codex: {
        harnessId: 'codex',
        binary: 'gh',
        installed: true,
        version: '2.50.0',
        loginState: 'logged-out',
        reloginHint: 'gh auth login',
        detectedMode: 'unverified',
        derivedBilling: 'unknown',
        offeredModels: [
          { id: 'o3-mini', displayName: 'o3-mini', family: 'openai' },
        ],
        modelList: { status: 'listed' },
        lastSyncedAt: new Date().toISOString(),
      },
    },
  }, project);

  const view = workerPoolDoctorView({ projectRoot: project, env });
  assert.equal(view.state, 'synced');
  assert.equal(view.models.listedCount, 1);
  const codex = view.harnesses.find((h: any) => h.harness === 'codex');
  assert.ok(codex);
  // 172 IC-003: the catalogue's old loginState and reloginHint are not read; codex has no login recipe.
  assert.equal(codex.login.state, 'unknown');
  assert.match(codex.login.reason, /^no-recipe: /);
  assert.equal('reloginHint' in codex, false);
  assert.equal(codex.effectiveBilling.value, 'unknown');

  let textOutput = '';
  const originalLog = console.log;
  console.log = (msg: string = '') => { textOutput += msg + '\n'; };

  try {
    const code = await handleDoctorCommand({ projectRoot: project, json: false, env });
    assert.equal(code, 0);
    assert.ok(textOutput.includes('[Worker Pool & Models]'));
    assert.ok(textOutput.includes('codex'));
    assert.ok(textOutput.includes('login: unknown (no login check: '));
    assert.ok(textOutput.includes('Models: 0 enabled, 1 listed'));
  } finally {
    console.log = originalLog;
  }
});

test('182 sync prints the models that are new or no longer listed under the harness line, and --json carries them', { skip: process.platform === 'win32' && 'the fake CLI is linked by symlink on POSIX' }, async (t: any) => {
  const { createScratch, childEnv } = require('../helper/scratch-env.ts');
  const { linkBin } = require('../helper/fake-harness-cli.ts');
  const scratch = createScratch('doflow-models-changes-');
  const env = childEnv(scratch, { PATH: linkBin(path.join(scratch.dir, 'bin'), ['opencode']) });
  const project = path.join(scratch.dir, 'project');
  fs.mkdirSync(project, { recursive: true });
  const run = async (listing: string, json = false) => {
    let out = '';
    const original = console.log;
    console.log = (msg: string) => { out += `${msg}\n`; };
    try {
      const code = await handleModelsCommand({ action: 'sync', actionGiven: true, harness: 'opencode', json, projectRoot: project, env, syncOptions: { listExecImpl: async () => listing } });
      assert.equal(code, 0);
    } finally { console.log = original; }
    return out;
  };
  const first = await run('p/old\np/stays\n');
  assert.doesNotMatch(first, /new since the last sync|no longer listed/);
  const second = await run('p/stays\np/fresh\n');
  assert.match(second, /Synced harness 'opencode'.*models: 2\n/);
  assert.match(second, /\n    new since the last sync: p\/fresh\n    no longer listed: p\/old\n/);
  const third = JSON.parse(await run('p/stays\np/fresh\np/more\n', true));
  assert.deepEqual([third.changes.new, third.changes.removed, third.modelList.source], [['p/more'], [], 'command']);
});
