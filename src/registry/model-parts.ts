'use strict';

// 169 design §4: the descriptor grammar for the parts of a model binding beyond the model id. `worker.provider` and
// `worker.effort` are capability entries with a closed transport (a flag, or a separator joined to the model id), and
// `worker.modelList` gains `columns` and `providerInId`. This file holds the constants once (the runtime's model-choice
// module imports them) and the static checks of §4.4; `validateWorker` in index.ts calls it. Pure; no runtime require.
//
// Ceilings, accepted: rule 4 substitutes each declared level (or the sample value `sample` for `per-model` levels and
// for a provider) into the transport argv and runs the widening and secret matchers on the result, so a `per-model` or
// provider value that is only widening for one specific string is not caught here; the launcher checks the final argv.

const { wideningProblem } = require('./widening-flags.ts');
const { secretProblem } = require('./secret-flags.ts');

/** How a part reaches the harness: its own flag, or a separator joined to the model id (prefix for a provider, suffix for an effort). */
const TRANSPORT_KINDS = Object.freeze(['flag', 'id-prefix', 'id-suffix']);
const SEPARATORS = Object.freeze(['/', ':', '#', '@']);
const PROVIDER_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const EFFORT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;
/** The fields a `modelList.columns` entry may fill, each with the fixed converter its value goes through (§4.3). */
const COLUMN_TARGETS = Object.freeze({
  provider: 'token',
  displayName: 'cleanName',
  contextTokens: 'size',
  maxOutputTokens: 'size',
  reasoning: 'yes-no',
  imageInput: 'yes-no',
  effortLevels: 'comma-list',
} as Record<string, string>);

/** A process environment variable name a descriptor may declare (`overrideEnv`, a `sessionEffort` marker or source). */
const ENV_NAME_RE = /^[A-Z][A-Z0-9_]{0,63}$/;
const OVERRIDE_ENV_MAX = 4;
const FLAG_RE = /^(?:--[A-Za-z0-9][A-Za-z0-9-]*|-[A-Za-z0-9])$/;
const KEY_ASSIGNMENT_RE = /^([A-Za-z0-9_.-]{1,64})=\{effort\}$/;
const COLUMN_HEADER_RE = /^[a-z][a-z0-9-]*$/;
const LEVELS_MAX = 16;
const ENTRY_MAX_BYTES = 2048;
const SAFETY_ARGV = Object.freeze(['readOnly', 'spawnDenial', 'isolatedEdit']);
const RECIPE_ARGV = Object.freeze(['oneShot', 'structuredOutput', 'mainSession']);
// 178 §3.3: the effort transport flag appears in no recipe argv at all; the control channel's argv is one of them.
const EFFORT_ARGV = Object.freeze([...RECIPE_ARGV, 'controlChannel', ...SAFETY_ARGV]);
const SAMPLE_VALUE = 'sample';

type Fail = (key: string, message: string) => void;
const isObject = (value: any): boolean => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasPlaceholder = (text: string): boolean => /\{[^{}]*\}/.test(text);

/** `modelList.columns` and `modelList.providerInId` of a `supported` listing: their own shape (§4.3). */
function validateModelListColumns(entry: any, fail: Fail): void {
  if (Object.hasOwn(entry, 'providerInId') && entry.providerInId !== true) fail('modelList', 'providerInId must be true');
  if (!Object.hasOwn(entry, 'columns')) return;
  const columns = entry.columns;
  if (!isObject(columns)) { fail('modelList', 'columns must be an object'); return; }
  const idColumn = typeof entry.parse === 'string' && entry.parse.startsWith('table-column:') ? entry.parse.slice('table-column:'.length) : null;
  if (idColumn === null) fail('modelList', 'columns requires parse table-column:<name>');
  const targets = Object.keys(columns);
  if (targets.length === 0) { fail('modelList', 'columns must name at least one target'); return; }
  const seen = new Set<string>();
  for (const target of targets) {
    if (!Object.hasOwn(COLUMN_TARGETS, target)) { fail('modelList', `columns has unknown target '${target}'`); continue; }
    const header = columns[target];
    if (typeof header !== 'string' || !COLUMN_HEADER_RE.test(header)) { fail('modelList', `columns.${target} header must match ${COLUMN_HEADER_RE}`); continue; }
    if (header === idColumn) fail('modelList', `columns.${target} header must not be the id column '${idColumn}'`);
    if (seen.has(header)) fail('modelList', 'columns headers must be distinct');
    seen.add(header);
  }
}

// 182: the `file` and `static` sources of `worker.modelList`. Pure, like the rest of this file: the home directory and the
// file itself are met only at run time (src/runtime/models/list-models.ts), which refuses a path whose realpath leaves home.
/** A file source's path: `~/` then plain segments (no `.`, `..`, empty segment, backslash, space or control character). */
const MODEL_LIST_FILE_RE = /^~\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+$/;
const MODEL_LIST_FILE_MAX = 200;
/** A key in the JSON a file source reads: a plain name, never a prototype name. */
const JSON_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const JSON_KEY_FORBIDDEN = Object.freeze(['__proto__', 'constructor', 'prototype']);
const JSON_PATH_MAX_SEGMENTS = 4;
const FILTER_VALUE_MAX = 64;
/** The one parse id of a file source. */
const FILE_PARSE = 'json-array-field';
const STATIC_MAX = 50;
const STATIC_NAME_MAX = 120;
/** The same id rule as the settings `model-id` type (src/runtime/settings/files.ts), without whitespace: a listed id is one token. */
const STATIC_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/@()[\]#+-]{0,119}$/;
const CONTROLS_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

const jsonKeyProblem = (name: string, value: any): string | null => (typeof value !== 'string' || !JSON_KEY_RE.test(value) || JSON_KEY_FORBIDDEN.includes(value)
  ? `${name} must be a plain key name matching ${JSON_KEY_RE}` : null);

/** `modelList.file` and the fields that say how to read it. */
function validateModelListFile(entry: any, fail: Fail): void {
  const file = entry.file;
  if (typeof file !== 'string' || file === '') fail('modelList', 'file must be a path beginning ~/');
  else if (file.startsWith('/') || /^[A-Za-z]:/.test(file) || file.includes('\\')) fail('modelList', 'file must begin ~/ and be under the home directory, not an absolute path');
  else if (!file.startsWith('~/')) fail('modelList', 'file must begin ~/');
  else if (file.slice(2).split('/').some((segment: string) => segment === '..')) fail('modelList', "file must not contain a '..' segment");
  else if (file.length > MODEL_LIST_FILE_MAX || !MODEL_LIST_FILE_RE.test(file)) {
    fail('modelList', `file must be ~/ then plain path segments of letters, digits, . _ - (at most ${MODEL_LIST_FILE_MAX} characters, no '.' or empty segment)`);
  } else if (file.slice(2).split('/').some((segment: string) => segment === '.')) fail('modelList', "file must not contain a '.' segment");
  if (entry.parse !== FILE_PARSE) fail('modelList', `a file source requires parse ${FILE_PARSE}`);
  const path = entry.path;
  const segments = typeof path === 'string' ? path.split('.') : [];
  if (typeof path !== 'string' || segments.length > JSON_PATH_MAX_SEGMENTS || segments.some((segment: string) => jsonKeyProblem('path', segment))) {
    fail('modelList', `path must be 1 to ${JSON_PATH_MAX_SEGMENTS} plain key names joined by '.'`);
  }
  const idProblem = jsonKeyProblem('idKey', entry.idKey);
  if (idProblem) fail('modelList', idProblem);
  if (Object.hasOwn(entry, 'nameKey')) {
    const nameProblem = jsonKeyProblem('nameKey', entry.nameKey);
    if (nameProblem) fail('modelList', nameProblem);
  }
  if (Object.hasOwn(entry, 'filter')) {
    const filter = entry.filter;
    if (!isObject(filter) || Object.keys(filter).sort().join() !== 'equals,key') fail('modelList', 'filter must be {key, equals}');
    else {
      const keyProblem = jsonKeyProblem('filter.key', filter.key);
      if (keyProblem) fail('modelList', keyProblem);
      if (typeof filter.equals !== 'string' || filter.equals === '' || filter.equals.length > FILTER_VALUE_MAX || CONTROLS_RE.test(filter.equals)) {
        fail('modelList', `filter.equals must be a string of 1 to ${FILTER_VALUE_MAX} characters with no control character`);
      }
    }
  }
}

/** `modelList.static`: 1 to 50 distinct `{id, displayName?}` entries; each id is a model id the settings check accepts. */
function validateModelListStatic(entry: any, fail: Fail): void {
  const models = entry.static;
  if (!Array.isArray(models) || models.length < 1 || models.length > STATIC_MAX) { fail('modelList', `static must be an array of 1 to ${STATIC_MAX} entries`); return; }
  const seen = new Set<string>();
  models.forEach((model: any, index: number) => {
    const at = `static[${index}]`;
    if (!isObject(model) || Object.keys(model).some((key) => key !== 'id' && key !== 'displayName')) { fail('modelList', `${at} must be {id, displayName?}`); return; }
    if (typeof model.id !== 'string' || !STATIC_ID_RE.test(model.id)) fail('modelList', `${at}.id must be a model id (a letter or digit first, then letters, digits and . _ : / @ ( ) [ ] # + -, at most 120 characters, no space)`);
    else if (seen.has(model.id)) fail('modelList', `${at}.id '${model.id}' is listed twice`);
    else seen.add(model.id);
    if (Object.hasOwn(model, 'displayName') && (typeof model.displayName !== 'string' || model.displayName.trim() === '' || model.displayName.length > STATIC_NAME_MAX || CONTROLS_RE.test(model.displayName))) {
      fail('modelList', `${at}.displayName must be a string of 1 to ${STATIC_NAME_MAX} characters with no control character`);
    }
  });
}

function levelsProblem(levels: any): string | null {
  if (levels === 'per-model') return null;
  if (!Array.isArray(levels) || levels.length < 1 || levels.length > LEVELS_MAX
    || levels.some((level: any) => typeof level !== 'string' || !EFFORT_RE.test(level)) || new Set(levels).size !== levels.length) {
    return `levels must be 1 to ${LEVELS_MAX} distinct names or "per-model"`;
  }
  return null;
}

/** The transport flag of a `flag` entry whose argv has its exact shape, or null (and the problem is reported). */
function checkFlagArgv(key: string, entry: any, fail: Fail): string | null {
  const effort = key === 'effort';
  const argv = entry.argv;
  const value = Array.isArray(argv) ? argv[1] : undefined;
  const valueOk = effort ? value === '{effort}' || (typeof value === 'string' && KEY_ASSIGNMENT_RE.test(value)) : value === '{provider}';
  if (!Array.isArray(argv) || argv.length !== 2 || typeof argv[0] !== 'string' || !FLAG_RE.test(argv[0]) || !valueOk) {
    fail(key, effort ? 'via flag requires argv [<flag>, "{effort}"] or [<flag>, "<key>={effort}"]' : 'via flag requires argv [<flag>, "{provider}"]');
    return null;
  }
  return argv[0];
}

const holdsFlag = (argv: any, flag: string): boolean => Array.isArray(argv)
  && argv.some((item: any) => item === flag || (typeof item === 'string' && item.startsWith(`${flag}=`)));

const KEY_SHAPE_RE = /^[A-Za-z0-9_.-]+=/;

/** 180 §7: a keyed effort (`<flag> <key>={effort}`) shares its flag with other pairs, so only a pair that sets the key is refused. */
function keyedEffortProblems(argv: any, flag: string, effortKey: string): string[] {
  if (!Array.isArray(argv)) return [];
  const problems: string[] = [];
  const sets = (text: any): boolean => typeof text === 'string' && text.startsWith(`${effortKey}=`);
  const shaped = (text: any): boolean => typeof text === 'string' && KEY_SHAPE_RE.test(text);
  for (let i = 0; i < argv.length; i++) {
    const item = argv[i];
    if (typeof item !== 'string') continue;
    let value: any;
    if (item === flag) { value = argv[i + 1]; i++; }
    else if (item.startsWith(`${flag}=`)) value = item.slice(flag.length + 1);
    else if (sets(item)) { problems.push('sets'); continue; }
    else continue;
    if (sets(value)) problems.push('sets');
    else if (!shaped(value)) problems.push('unreadable');
  }
  return problems;
}

/** Rule 3: where a transport flag may appear in the other recipes of the block. */
function checkFlagPlacement(key: string, flag: string, worker: any, fail: Fail, entry: any): void {
  if (key === 'effort') {
    const keyed = KEY_ASSIGNMENT_RE.exec(entry.argv[1]);
    for (const name of EFFORT_ARGV) {
      const argv = worker[name]?.argv;
      if (!keyed) {
        // 178 §3.3 (FR-012): an effort comes only from a binding or the session, so no recipe carries its flag, fixed value or not.
        if (holdsFlag(argv, flag)) fail(key, `transport flag '${flag}' must not appear in ${name}: an effort comes only from a binding or the session`);
        continue;
      }
      for (const problem of keyedEffortProblems(argv, flag, keyed[1])) {
        fail(key, problem === 'sets'
          ? `transport flag '${flag}' must not set '${keyed[1]}' in ${name}: an effort comes only from a binding or the session`
          : `transport flag '${flag}' is followed by no key=value, so its key cannot be read in ${name}`);
      }
    }
    return;
  }
  for (const name of SAFETY_ARGV) {
    if (holdsFlag(worker[name]?.argv, flag)) fail(key, `transport flag '${flag}' must not appear in ${name}`);
  }
  for (const name of RECIPE_ARGV) {
    const argv = worker[name]?.argv;
    if (!Array.isArray(argv)) continue;
    argv.forEach((item: any, index: number) => {
      if (typeof item !== 'string') return;
      let value: string | undefined;
      if (item === flag) value = argv[index + 1];
      else if (item.startsWith(`${flag}=`)) value = item.slice(flag.length + 1);
      else return;
      if (typeof value !== 'string' || value === '' || hasPlaceholder(value) || value.startsWith('-')) {
        fail(key, `transport flag '${flag}' in ${name} must be followed by a fixed value (or written ${flag}=<value>)`);
      }
    });
  }
}

/** Rule 4: the transport argv with each value substituted must not be a widening flag or print a secret. */
function checkSubstitutions(key: string, entry: any, worker: any, declared: any, secretDeclared: any, fail: Fail): void {
  const effort = key === 'effort';
  const listed = effort && Array.isArray(entry.levels);
  const values: string[] = listed ? entry.levels : [SAMPLE_VALUE];
  const what = listed ? 'levels value' : 'sample value';
  const assignment = effort ? KEY_ASSIGNMENT_RE.exec(entry.argv[1]) : null;
  for (const value of values) {
    const argv = entry.argv.map((item: string) => item.replace(effort ? '{effort}' : '{provider}', value));
    // A config-override carrier: `<key>=<value>` is read by the same matcher a `--config key=value` pair is.
    const carriers = [argv, ...(assignment ? [['--config', `${assignment[1]}=${value}`]] : [])];
    for (const candidate of carriers) {
      const widening = wideningProblem(candidate, { binary: worker.cli?.binary, declared });
      if (widening) { fail(key, `${what} '${value}' makes the transport argv contain the widening flag '${widening}'`); return; }
    }
    const secret = secretProblem(argv, { binary: worker.cli?.binary, declared: secretDeclared });
    if (secret) { fail(key, `${what} '${value}' makes the transport argv contain the secret-printing flag or command '${secret}'`); return; }
  }
}

/** Rule 2 for one supported `provider` or `effort` entry; returns the transport flag when it is a well-formed `flag` entry. */
function checkTransport(key: string, entry: any, fail: Fail): string | null {
  const effort = key === 'effort';
  const kinds = effort ? ['flag', 'id-suffix'] : ['flag', 'id-prefix'];
  const via = entry.via;
  if (!Object.hasOwn(entry, 'via')) return null; // 'requires recipe field' is reported by validateWorker
  if (!kinds.includes(via)) { fail(key, `via must be ${kinds[0]} or ${kinds[1]}`); return null; }
  let flag: string | null = null;
  if (via === 'flag') {
    if (Object.hasOwn(entry, 'separator')) fail(key, "via flag takes no 'separator'");
    flag = checkFlagArgv(key, entry, fail);
  } else {
    if (Object.hasOwn(entry, 'argv')) fail(key, `via ${via} takes no 'argv'`);
    if (!Object.hasOwn(entry, 'separator')) fail(key, `via ${via} requires 'separator'`);
    else if (!SEPARATORS.includes(entry.separator)) fail(key, `separator must be one of ${SEPARATORS.join(' ')}`);
  }
  if (effort) {
    if (Object.hasOwn(entry, 'levels')) {
      const problem = levelsProblem(entry.levels);
      if (problem) fail(key, problem);
    }
    if (Object.hasOwn(entry, 'offLevel')) {
      if (!Array.isArray(entry.levels)) fail(key, 'offLevel is allowed only with a list of levels');
      else if (!entry.levels.includes(entry.offLevel)) fail(key, 'offLevel must be one of levels');
    }
    if (Object.hasOwn(entry, 'mayLower') && typeof entry.mayLower !== 'boolean') fail(key, 'mayLower must be a boolean');
    if (Object.hasOwn(entry, 'overrideEnv')) {
      const names = entry.overrideEnv;
      if (!Array.isArray(names) || names.length < 1 || names.length > OVERRIDE_ENV_MAX
        || names.some((name: any) => typeof name !== 'string' || !ENV_NAME_RE.test(name)) || new Set(names).size !== names.length) {
        fail(key, `overrideEnv must be 1 to ${OVERRIDE_ENV_MAX} distinct variable names matching ${ENV_NAME_RE}`);
      }
    }
  }
  return flag;
}

/** Design §4.4 rules 1 to 7 for a worker block. `declared` and `secretDeclared` are the block's own flag lists. */
function validateModelParts(worker: any, fail: Fail, { declared = [], secretDeclared = [] }: { declared?: any; secretDeclared?: any } = {}): void {
  const supported = (entry: any) => isObject(entry) && entry.status === 'supported';
  for (const key of ['provider', 'effort']) {
    const entry = worker[key];
    if (!isObject(entry)) continue;
    const bytes = Buffer.byteLength(JSON.stringify(entry));
    if (bytes > ENTRY_MAX_BYTES) fail(key, `entry is ${bytes} bytes serialized; the limit is ${ENTRY_MAX_BYTES}`);
    if (entry.status !== 'supported') continue;
    if (!supported(worker.model)) fail(key, "requires worker 'model' to be supported");
    const flag = checkTransport(key, entry, fail);
    if (flag === null) continue;
    checkFlagPlacement(key, flag, worker, fail, entry);
    checkSubstitutions(key, entry, worker, declared, secretDeclared, fail);
  }

  const list = worker.modelList;
  if (!isObject(list) || list.status !== 'supported') return;
  const columns = isObject(list.columns) ? list.columns : {};
  if (Object.hasOwn(columns, 'provider') && !supported(worker.provider)) fail('modelList', "columns.provider requires worker 'provider' to be supported");
  if (list.providerInId === true) {
    if (!supported(worker.provider)) fail('modelList', "providerInId requires worker 'provider' to be supported");
    else if (worker.provider.via !== 'id-prefix') fail('modelList', "providerInId requires worker 'provider' via id-prefix");
  }
  for (const target of ['effortLevels', 'reasoning']) {
    if (Object.hasOwn(columns, target) && !supported(worker.effort)) fail('modelList', `columns.${target} requires worker 'effort' to be supported`);
  }
}

/**
 * 178 §3.2: `worker.effort.levels` is declared lowest first. Across the harness set, two lists that share two names must
 * list them in the same order; a reversed list is refused. It cannot prove a list ascends. Returns the problem or null.
 */
function levelOrderProblem(harnesses: any[]): string | null {
  const lists: { id: string, levels: string[] }[] = [];
  for (const harness of Array.isArray(harnesses) ? harnesses : []) {
    const levels = harness?.worker?.effort?.levels;
    if (Array.isArray(levels)) lists.push({ id: String(harness.id), levels });
  }
  for (let i = 0; i < lists.length; i++) {
    for (let j = i + 1; j < lists.length; j++) {
      const a = lists[i];
      const b = lists[j];
      const sharedA = a.levels.filter((level) => b.levels.includes(level));
      const sharedB = b.levels.filter((level) => a.levels.includes(level));
      if (sharedA.join() !== sharedB.join()) {
        return `worker.effort.levels of '${a.id}' and '${b.id}' list shared levels in opposite order (${sharedA.join(', ')} against ${sharedB.join(', ')}); levels are declared lowest first`;
      }
    }
  }
  return null;
}

/** A package worker may not read a file from the user's home: that is for a built-in harness, whose recipe ships reviewed with DoFlow.
 * Returns the refusal, or null (a `static` or `argv` source, or no list). */
const PACKAGE_FILE_SOURCE_FAULT = 'a package worker cannot use a file source (a built-in harness can)';
function packageModelListFault(worker: any): string | null {
  return isObject(worker?.modelList) && Object.hasOwn(worker.modelList, 'file') ? PACKAGE_FILE_SOURCE_FAULT : null;
}

module.exports = {
  PACKAGE_FILE_SOURCE_FAULT, packageModelListFault,
  TRANSPORT_KINDS, SEPARATORS, PROVIDER_RE, EFFORT_RE, ENV_NAME_RE, COLUMN_TARGETS, LEVELS_MAX,
  FILE_PARSE, validateModelParts, validateModelListColumns, validateModelListFile, validateModelListStatic, levelOrderProblem,
};
