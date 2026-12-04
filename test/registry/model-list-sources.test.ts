'use strict';
// 182 FR-001, FR-002, FR-004: `worker.modelList` names one source: a command (argv), a `file` under the user's home, or a
// `static` list. Each bad shape has one refusing case, built from an in-memory copy of a shipped worker block.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadRegistry, validateWorker } = require('../../src/registry/index.ts');

const REPO = path.resolve(__dirname, '../..');
const REGISTRY = loadRegistry({ repoRoot: REPO });
const shipped = (id: string) => structuredClone(REGISTRY.harnesses.find((h: any) => h.id === id).worker);
// Only the modelList errors count: a block of one harness moved to another id reports that harness's own evidence rules too.
const errorsOf = (w: any) => {
  const errors: string[] = [];
  validateWorker(w, "harness 'x'", errors);
  return errors.filter((e: string) => e.includes("worker 'modelList'"));
};
// A JSON round trip drops the keys a case sets to undefined, so `{ file: undefined }` means "no file".
const withList = (modelList: any) => { const w = shipped('opencode'); w.modelList = JSON.parse(JSON.stringify(modelList)); return w; };
const fileList = (extra: any = {}) => ({
  status: 'supported', file: '~/.example/models.json', parse: 'json-array-field', path: 'models', idKey: 'slug', nameKey: 'display_name',
  filter: { key: 'visibility', equals: 'list' }, verifiedOn: '2026-12-03', evidence: ['read on 2026-12-03'], ...extra,
});
const staticList = (extra: any = {}) => ({
  status: 'supported', static: [{ id: 'alpha' }, { id: 'beta', displayName: 'Beta' }], verifiedOn: '2026-12-03', evidence: ['help text, 2026-12-03'], ...extra,
});
const refused = (w: any, pattern: RegExp) => {
  const errors = errorsOf(w);
  assert.ok(errors.some((e: string) => pattern.test(e)), `expected ${pattern} in ${JSON.stringify(errors)}`);
};

test('the shipped codex recipe is a file source and the shipped claude recipe is a static list, both with evidence and a date', () => {
  const codex = shipped('codex').modelList;
  assert.equal(codex.status, 'supported');
  assert.equal(codex.file, '~/.codex/models_cache.json');
  assert.deepEqual([codex.parse, codex.path, codex.idKey, codex.nameKey, codex.filter], ['json-array-field', 'models', 'slug', 'display_name', { key: 'visibility', equals: 'list' }]);
  assert.equal(codex.verifiedOn, '2026-12-03');
  assert.ok(codex.evidence.length > 0 && codex.evidence.every((line: string) => !/\b(?:etag|comp_hash)\b\s*[:=]/i.test(line)));
  const claude = shipped('claude').modelList;
  assert.equal(claude.status, 'supported');
  assert.deepEqual(claude.static.map((m: any) => m.id), ['fable', 'opus', 'sonnet']);
  assert.equal(claude.verifiedOn, '2026-12-03');
  assert.match(claude.evidence.join(' '), /Use an alias for the latest model \(e\.g\. 'fable', 'opus', or 'sonnet'\)/);
  assert.deepEqual(errorsOf(shipped('codex')), []);
  assert.deepEqual(errorsOf(shipped('claude')), []);
});

test('a well-formed file recipe and a well-formed static recipe are accepted', () => {
  assert.deepEqual(errorsOf(withList(fileList())), []);
  assert.deepEqual(errorsOf(withList(fileList({ nameKey: undefined, filter: undefined, path: 'a.b.c' }))), []);
  assert.deepEqual(errorsOf(withList(staticList())), []);
  assert.deepEqual(errorsOf(withList(staticList({ static: Array.from({ length: 50 }, (_, i) => ({ id: `m${i}` })) }))), []);
});

test('a recipe naming two sources is refused', () => {
  refused(withList({ ...fileList(), argv: ['models'] }), /worker 'modelList': names more than one source \(argv, file\)/);
  refused(withList({ ...staticList(), file: '~/x.json' }), /worker 'modelList': names more than one source \(file, static\)/);
  refused(withList({ ...staticList(), argv: ['models'], parse: 'lines' }), /worker 'modelList': names more than one source \(argv, static\)/);
});

test('a field of another source is refused', () => {
  refused(withList(fileList({ columns: { provider: 'p' } })), /worker 'modelList': has unknown field 'columns' for status supported with a file source/);
  refused(withList(staticList({ parse: 'lines' })), /worker 'modelList': has unknown field 'parse' for status supported with a static source/);
  refused(withList({ status: 'supported', argv: ['models'], parse: 'lines', path: 'models' }), /worker 'modelList': has unknown field 'path' for status supported/);
});

test('a file that is not under the home directory is refused: absolute, no ~/, a .. segment, a . segment, a backslash or a space', () => {
  refused(withList(fileList({ file: '/etc/models.json' })), /worker 'modelList': file must begin ~\/ and be under the home directory/);
  refused(withList(fileList({ file: 'C:/models.json' })), /worker 'modelList': file must begin ~\/ and be under the home directory/);
  refused(withList(fileList({ file: '~\\models.json' })), /worker 'modelList': file must begin ~\/ and be under the home directory/);
  refused(withList(fileList({ file: '.codex/models.json' })), /worker 'modelList': file must begin ~\//);
  refused(withList(fileList({ file: '~root/models.json' })), /worker 'modelList': file must begin ~\//);
  refused(withList(fileList({ file: '~/../models.json' })), /worker 'modelList': file must not contain a '\.\.' segment/);
  refused(withList(fileList({ file: '~/a/../../models.json' })), /worker 'modelList': file must not contain a '\.\.' segment/);
  refused(withList(fileList({ file: '~/./models.json' })), /worker 'modelList': file must not contain a '\.' segment/);
  refused(withList(fileList({ file: '~/a b/models.json' })), /worker 'modelList': file must be ~\/ then plain path segments/);
  refused(withList(fileList({ file: '~/a//models.json' })), /worker 'modelList': file must be ~\/ then plain path segments/);
  refused(withList(fileList({ file: '~/' })), /worker 'modelList': file must be ~\/ then plain path segments/);
  refused(withList(fileList({ file: `~/${'a'.repeat(200)}` })), /worker 'modelList': file must be ~\/ then plain path segments/);
  refused(withList(fileList({ file: '' })), /worker 'modelList': file must be a path beginning ~\//);
  refused(withList(fileList({ file: 7 })), /worker 'modelList': file must be a path beginning ~\//);
});

test('a file recipe needs its parser, a plain key path, an id key, and a well-formed filter', () => {
  refused(withList(fileList({ parse: 'lines' })), /worker 'modelList': a file source requires parse json-array-field/);
  refused(withList(fileList({ parse: undefined })), /worker 'modelList': a file source requires parse json-array-field/);
  for (const bad of ['', 'a..b', 'a.b.c.d.e', '__proto__', 'a.constructor', 'a b', '1a', 7]) {
    refused(withList(fileList({ path: bad })), /worker 'modelList': path must be 1 to 4 plain key names/);
  }
  refused(withList(fileList({ path: undefined })), /worker 'modelList': path must be 1 to 4 plain key names/);
  refused(withList(fileList({ idKey: undefined })), /worker 'modelList': idKey must be a plain key name/);
  refused(withList(fileList({ idKey: 'a.b' })), /worker 'modelList': idKey must be a plain key name/);
  refused(withList(fileList({ idKey: 'prototype' })), /worker 'modelList': idKey must be a plain key name/);
  refused(withList(fileList({ nameKey: '__proto__' })), /worker 'modelList': nameKey must be a plain key name/);
  refused(withList(fileList({ filter: { key: 'visibility' } })), /worker 'modelList': filter must be \{key, equals\}/);
  refused(withList(fileList({ filter: { key: 'visibility', equals: 'list', extra: 1 } })), /worker 'modelList': filter must be \{key, equals\}/);
  refused(withList(fileList({ filter: 'visibility' })), /worker 'modelList': filter must be \{key, equals\}/);
  refused(withList(fileList({ filter: { key: 'a.b', equals: 'x' } })), /worker 'modelList': filter\.key must be a plain key name/);
  refused(withList(fileList({ filter: { key: 'k', equals: '' } })), /worker 'modelList': filter\.equals must be a string/);
  refused(withList(fileList({ filter: { key: 'k', equals: true } })), /worker 'modelList': filter\.equals must be a string/);
  refused(withList(fileList({ filter: { key: 'k', equals: 'a\u0007b' } })), /worker 'modelList': filter\.equals must be a string/);
});

test('a file or static recipe without evidence or a verification date is refused', () => {
  for (const make of [fileList, staticList]) {
    refused(withList(make({ evidence: undefined })), /worker 'modelList': a (?:file|static) source requires non-empty evidence/);
    refused(withList(make({ evidence: [] })), /worker 'modelList': a (?:file|static) source requires non-empty evidence/);
    refused(withList(make({ verifiedOn: undefined })), /worker 'modelList': a (?:file|static) source requires verifiedOn/);
    refused(withList(make({ verifiedOn: 'yesterday' })), /worker 'modelList': verifiedOn must be an ISO date/);
  }
});

test('a static list is refused when empty, over 50 entries, malformed, repeated or holding a bad id', () => {
  refused(withList(staticList({ static: [] })), /worker 'modelList': static must be an array of 1 to 50 entries/);
  refused(withList(staticList({ static: 'opus' })), /worker 'modelList': static must be an array of 1 to 50 entries/);
  refused(withList(staticList({ static: Array.from({ length: 51 }, (_, i) => ({ id: `m${i}` })) })), /worker 'modelList': static must be an array of 1 to 50 entries/);
  refused(withList(staticList({ static: ['opus'] })), /worker 'modelList': static\[0\] must be \{id, displayName\?\}/);
  refused(withList(staticList({ static: [{ id: 'a', note: 'x' }] })), /worker 'modelList': static\[0\] must be \{id, displayName\?\}/);
  for (const bad of ['', '-rf', ' lead', 'two words', 'tab\tid', '.hidden', '/abs', 'a'.repeat(121), 'semi;colon', 'new\nline', 7, null]) {
    refused(withList(staticList({ static: [{ id: bad }] })), /worker 'modelList': static\[0\]\.id must be a model id/);
  }
  refused(withList(staticList({ static: [{ id: 'a' }, { id: 'a' }] })), /worker 'modelList': static\[1\]\.id 'a' is listed twice/);
  refused(withList(staticList({ static: [{ id: 'a', displayName: '' }] })), /worker 'modelList': static\[0\]\.displayName must be a string/);
  refused(withList(staticList({ static: [{ id: 'a', displayName: 'x\u001b[31m' }] })), /worker 'modelList': static\[0\]\.displayName must be a string/);
  refused(withList(staticList({ static: [{ id: 'a', displayName: 'n'.repeat(121) }] })), /worker 'modelList': static\[0\]\.displayName must be a string/);
});

test('the command and none-recorded shapes keep their refusals', () => {
  refused(withList({ status: 'supported', parse: 'lines' }), /worker 'modelList': argv must be an array of strings/);
  refused(withList({ status: 'none-recorded', reason: 'x', file: '~/x.json' }), /worker 'modelList': has unknown field 'file' for status none-recorded/);
});
