'use strict';
// FU-cs52jk: the opt-in cross-file consistency check (`decision --action consistency`, reached by
// `validate --check=consistency`): a stale number+unit after a decision moved, and counts that
// disagree across the design files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { suiteTempDir } = require('../helper/tmp.ts');
const { bashPath } = require('../helper/bash-locator.ts');
const { runDecision } = require('../../src/runtime/decision-register.ts');

const SLUG = '001-demo';
const VALIDATOR = path.join(__dirname, '..', '..', 'core', 'shared', 'scripts', 'doflow', 'bash', 'validate-artifacts.sh');

function git(cwd: any, ...args: any[]) {
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'ignore' });
}

const decision = (id: number, over: any = {}) => ({
  id: `DEC-${String(id).padStart(3, '0')}`, topic: `t${id}`, statement: 'x', channel: 'question', stage: 'design', rationale: 'r',
  decidedBy: 'user', status: 'live', date: '2026-10-03', ...over,
});

/** A repo on feat/001-demo holding the given design files and, when `decisions` is given, a register. */
function feature(files: any, decisions: any[] | null) {
  const root = suiteTempDir('doflow-consistency-');
  git(root, 'init', '-q');
  git(root, 'commit', '-q', '--allow-empty', '-m', 'init');
  git(root, 'checkout', '-q', '-b', `feat/${SLUG}`);
  const featureDir = path.join(root, 'agent-docs', 'doflow', SLUG);
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(featureDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(featureDir, rel), content);
  }
  if (decisions) {
    fs.mkdirSync(path.join(featureDir, 'decisions'), { recursive: true });
    fs.writeFileSync(path.join(featureDir, 'decisions', 'register.json'), JSON.stringify({ version: 1, nextId: decisions.length + 1, decisions }));
  }
  return { root, featureDir };
}

const check = (r: any) => runDecision({ action: 'consistency', projectRoot: r.root });
const where = (run: any) => run.result.warnings.map((w: any) => `${w.rule} ${w.file}:${w.line} ${w.value}`);

// DEC-001 said 5 minutes; DEC-002 replaced it with 10.
const PEER = [
  decision(1, { statement: 'A lease expires after 5 minutes.', status: 'superseded', supersededBy: 'DEC-002' }),
  decision(2, { statement: 'A lease expires after 10 minutes.', supersedes: ['DEC-001'] }),
];

test('a design file still saying a superseded 5 minutes is a warning at path:line; exit code 0', () => {
  const r = feature({ 'design/design.md': '# D\n\nThe lease is held.\nA lease expires after 5 minutes.\n' }, PEER);
  const run = check(r);
  assert.equal(run.exitCode, 0);
  assert.deepEqual(where(run), ['stale-value design/design.md:4 5 minutes']);
  assert.match(run.result.warnings[0].message, /^design\/design\.md:4 says 5 minutes, which DEC-001 stated; DEC-002, which replaces it, states 10 minutes$/);
});

test('the same file with no link between the decisions gives no warning', () => {
  const unlinked = [decision(1, { statement: PEER[0].statement }), decision(2, { statement: PEER[1].statement })];
  const r = feature({ 'design/design.md': '# D\n\nA lease expires after 5 minutes.\n' }, unlinked);
  assert.deepEqual(check(r).result.warnings, []);
});

test('a narrows link counts for numbers; a literal counts only when the decision is wholly superseded', () => {
  const narrowed = [
    decision(1, { statement: 'Retry 3 times with `fast` mode.' }),
    decision(2, { statement: 'Retry 7 times with `slow` mode.', narrows: ['DEC-001'] }),
  ];
  const r = feature({ 'design/design.md': '# D\n\nRetry 3 times with `fast` mode.\n' }, narrowed);
  assert.deepEqual(where(check(r)), ['stale-value design/design.md:3 3 times']);
  assert.equal(check(r).result.warnings[0].message, 'design/design.md:3 says 3 times, which DEC-001 stated; DEC-002, which narrows it, states 7 times');
  const superseded = [{ ...narrowed[0], status: 'superseded', supersededBy: 'DEC-002' }, { ...narrowed[1], narrows: undefined, supersedes: ['DEC-001'] }];
  const r2 = feature({ 'design/design.md': '# D\n\nRetry 3 times with `fast` mode.\n' }, superseded);
  assert.deepEqual(where(check(r2)), ['stale-value design/design.md:3 3 times', 'stale-value design/design.md:3 `fast`']);
  assert.equal(check(r2).result.warnings[1].message, 'design/design.md:3 says `fast`, which DEC-001 stated; DEC-002, which replaces it, no longer states it');
});

test('fences, comments, History and a line naming the replacing decision are not read', () => {
  const body = [
    '# D', '', '```', 'A lease expires after 5 minutes.', '```', '', '<!-- A lease expires after 5 minutes. -->',
    'Moved from 5 minutes to 10 minutes (DEC-002).', '', '## 9. History', '', 'A lease expires after 5 minutes.', '',
  ].join('\n');
  assert.deepEqual(check(feature({ 'design/design.md': body }, PEER)).result.warnings, []);
});

test('a count that differs across files is reported at each file:line; consistent counts are not', () => {
  const r = feature({
    'design/design.md': '# D\n\nThe model has 22 tables.\n',
    'design/data-model.md': '# M\n\n| Tables: 21 |\n',
  }, null);
  const run = check(r);
  assert.deepEqual(where(run), ['count-mismatch design/design.md:3 22', 'count-mismatch design/data-model.md:3 21']);
  assert.match(run.result.warnings[0].message, /counts tables as 22; elsewhere: design\/data-model\.md:3 says 21/);
  const ok = feature({
    'design/design.md': '# D\n\nThe model has 22 tables and 5 minutes of lease.\n',
    'design/data-model.md': '# M\n\nTables: 22. A lease is 10 minutes.\n',
  }, null);
  assert.deepEqual(check(ok).result.warnings, []);
});

test('validate: --check=consistency lists warnings apart from findings and keeps the exit code; without it the output is unchanged', () => {
  const r = feature({ 'design/design.md': '# D\n\nA lease expires after 5 minutes.\n' }, PEER);
  const design = path.join(r.featureDir, 'design', 'design.md');
  const run = (...args: string[]) => spawnSync(bashPath(), [VALIDATOR, ...args, design], { cwd: r.root, encoding: 'utf8' });
  const plain = run('--json');
  assert.equal(plain.status, 0);
  assert.equal(plain.stdout, '{"ok":true,"findings":[]}\n');
  const withCheck = run('--json', '--check=consistency');
  assert.equal(withCheck.status, 0, withCheck.stderr);
  const parsed = JSON.parse(withCheck.stdout);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.warnings.map((w: any) => `${w.file}:${w.line}`), ['design/design.md:3']);
  assert.match(run('--check=consistency').stdout, /warning\s+stale-value design\/design\.md:3 says 5 minutes/);
  assert.equal(run('--check=nope').status, 2);
});

// A check that could not run is reported as not run, never as "no warnings" (exit code unchanged).
function validatorCopy(dispatcher: string | null) {
  const lib = suiteTempDir('doflow-consistency-skip-');
  fs.mkdirSync(path.join(lib, 'bash'), { recursive: true });
  const copy = path.join(lib, 'bash', 'validate-artifacts.sh');
  fs.copyFileSync(VALIDATOR, copy);
  if (dispatcher !== null) {
    fs.mkdirSync(path.join(lib, 'bin'), { recursive: true });
    fs.writeFileSync(path.join(lib, 'bin', 'doflow-run'), dispatcher);
  }
  return copy;
}

for (const [name, dispatcher, reason] of [
  ['the dispatcher is absent', null, 'dispatcher-absent'],
  ['the decision verb prints no JSON', '#!/usr/bin/env bash\necho "not json"\n', 'no-json-from-decision'],
] as Array<[string, string | null, string]>) {
  test(`validate: --check=consistency says not run when ${name}; text and JSON, exit code kept`, () => {
    const r = feature({ 'design/design.md': '# D\n\nA lease expires after 5 minutes.\n' }, PEER);
    const design = path.join(r.featureDir, 'design', 'design.md');
    const copy = validatorCopy(dispatcher);
    const run = (...args: string[]) => spawnSync(bashPath(), [copy, ...args, design], { cwd: r.root, encoding: 'utf8' });
    const text = run('--check=consistency');
    assert.equal(text.status, 0, text.stderr);
    assert.match(text.stdout, new RegExp(`^consistency: not run \\(${reason}\\)$`, 'm'));
    assert.doesNotMatch(text.stdout, /no warnings/);
    assert.match(text.stderr, new RegExp(`^note: ${reason};`, 'm'));
    const json = run('--json', '--check=consistency');
    assert.equal(json.status, 0, json.stderr);
    assert.deepEqual(JSON.parse(json.stdout), { ok: true, findings: [], consistencySkipped: reason });
  });
}
