'use strict';

// Asks where a harness's model ids come from, as its registry `worker.modelList` recipe says: its own CLI (a command,
// run only by `doflow models --action sync` and the bind picker, never by a hook or a read verb; the process runs
// without a shell, bounded in time, and its whole process tree is ended on timeout: probeExec in
// src/install/tool-lifecycle.ts), a JSON file under the user's home (read, never written, no process), or a fixed
// list the registry holds (no process, no file).

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parserFor } = require('./parsers.ts');
const { validateValue } = require('../settings/files.ts');
import type { ListedModel, ParseTally } from './parsers.ts';

/** A listing may call the network (agy fetches its list), so it gets longer than a status probe. */
const LIST_TIMEOUT_MS = 20000;
/** The listing is another program's output: read at most this much of it (the process is ended past it), keep at most this many ids. */
const LIST_MAX_BYTES = 256 * 1024;
/** A `file` source is a JSON cache the harness keeps, which can be larger than a command's output: read at most this much of it. */
const FILE_MAX_BYTES = 2 * 1024 * 1024;
const LIST_MAX_MODELS = 500;

/** Where a listing came from: the harness's CLI, a file it keeps, or the registry's own fixed list. */
export type ListSource = 'command' | 'file' | 'static';

export type ModelListing =
  | { status: 'listed'; source: ListSource; models: ListedModel[]; dropped: number; capped: boolean; columns?: string[]; columnFaults?: number }
  | { status: 'none-recorded'; models: ListedModel[]; reason: string }
  | { status: 'failed'; models: ListedModel[]; reason: string };

/** The home directory a `file` source is resolved against: `homeDir` when given, else the absolute `HOME` of `env`, else the account's. */
function homeOf(env: any, homeDir?: string): string {
  if (typeof homeDir === 'string' && path.isAbsolute(homeDir)) return homeDir;
  return typeof env?.HOME === 'string' && path.isAbsolute(env.HOME) ? env.HOME : os.homedir();
}

/** The text of a `file` source (`~/<segments>` under `home`), or why it cannot be used. The file is only read: it must resolve,
 * after symbolic links, to a regular file inside the real home directory, and must not be over `FILE_MAX_BYTES`. */
function readHomeFile(file: string, home: string): { text: string } | { reason: string } {
  const segments = typeof file === 'string' && file.startsWith('~/') ? file.slice(2).split('/') : [];
  if (segments.length === 0 || segments.some((segment) => segment === '' || segment === '.' || segment === '..')) return { reason: 'the recipe path is not under the home directory' };
  let fd: number | null = null;
  try {
    const root = fs.realpathSync(home);
    const real = fs.realpathSync(path.join(root, ...segments));
    if (real !== root && !real.startsWith(root + path.sep)) return { reason: 'the path resolves outside the home directory' };
    // Check before opening: opening a FIFO for reading blocks until a writer appears.
    if (!fs.statSync(real).isFile()) return { reason: 'it is not a regular file' };
    fd = fs.openSync(real, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0));
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) return { reason: 'it is not a regular file' };
    const over = { reason: `it is over ${FILE_MAX_BYTES / (1024 * 1024)} MiB` };
    if (stat.size > FILE_MAX_BYTES) return over;
    const buffer = Buffer.alloc(FILE_MAX_BYTES + 1);
    let length = 0;
    for (;;) {
      const read = fs.readSync(fd, buffer, length, buffer.length - length, null);
      if (read === 0) break;
      length += read;
      if (length > FILE_MAX_BYTES) return over;
    }
    return { text: buffer.toString('utf8', 0, length) };
  } catch (error: any) {
    return { reason: error?.code === 'ENOENT' ? 'it does not exist' : error?.code === 'EACCES' || error?.code === 'EPERM' ? 'it cannot be read (permission)' : 'it could not be read' };
  } finally {
    if (fd !== null) try { fs.closeSync(fd); } catch { /* read-only: nothing to flush */ }
  }
}

type Recipe = { recipe: any; source: ListSource; binary: string; parse: any; what: string };

/** The recipe checks every listing starts with: `done` is the listing to return, else the recipe's parts. `binaryPath` is the binary
 * found on the caller's PATH; with none, nothing starts or is read and the listing is `failed` (not installed). */
function recipeOf(descriptor: any, binaryPath?: string | null): { done: ModelListing } | Recipe {
  const recipe = descriptor?.modelList;
  if (!recipe) return { done: { status: 'none-recorded', models: [], reason: 'the registry records no model listing command for this harness' } };
  if (recipe.status !== 'supported') return { done: { status: 'none-recorded', models: [], reason: String(recipe.reason || 'no model listing command is recorded') } };
  const source: ListSource = Object.hasOwn(recipe, 'static') ? 'static' : Object.hasOwn(recipe, 'file') ? 'file' : 'command';
  const binary = descriptor?.cli?.binary;
  const parse = source === 'static' ? null : parserFor(recipe, descriptor?.provider?.separator);
  if ((source !== 'static' && !parse) || typeof binary !== 'string') return { done: { status: 'failed', models: [], reason: `the registry modelList recipe is not usable (parse ${JSON.stringify(recipe.parse)})` } };
  // What the reasons name: the command, the file, or the registry's own list.
  const what = source === 'command' ? `${binary} ${recipe.argv.join(' ')}` : source === 'file' ? String(recipe.file) : `${binary} (the registry's list)`;
  if (!binaryPath) return { done: { status: 'failed', models: [], reason: `${what}: ${binary} is not installed` } };
  return { recipe, source, binary, parse, what };
}

/** The ids of a `static` or `file` source, read without a process: the recipe's own list, or the file under `homeDir` (read only). */
function readLocal({ recipe, source, parse, what }: Recipe, tally: ParseTally, env: any, homeDir?: string): { parsed: ListedModel[] } | { done: ModelListing } {
  if (source === 'static') return { parsed: (Array.isArray(recipe.static) ? recipe.static : []).map((model: any) => (model?.displayName ? { id: model.id, displayName: model.displayName } : { id: model?.id })) };
  const read = readHomeFile(recipe.file, homeOf(env, homeDir));
  if ('reason' in read) return { done: { status: 'failed', models: [], reason: `${what}: ${read.reason}` } };
  try { return { parsed: parse(read.text, tally) }; } catch (error: any) { return { done: { status: 'failed', models: [], reason: `${what}: ${String(error?.message || 'it could not be read')}` } }; }
}

/** The usable ids of `parsed`, capped, as the listing every source ends with. */
function listingOf(parsed: ListedModel[], { recipe, source, what }: Recipe, tally: ParseTally): ModelListing {
  // The ids go into settings and a launch argv, so an id the settings check would refuse (a leading dash, a control
  // character, whitespace, over 120 characters) is dropped here, and the count is shown.
  const usable = parsed.filter((model) => !/\s/.test(model.id) && !validateValue({ type: 'model-id' }, model.id));
  const models = usable.slice(0, LIST_MAX_MODELS);
  if (models.length === 0) {
    const rejected = parsed.length ? ` (${parsed.length} rejected as not model ids)` : '';
    const none = source === 'command' ? `${what} printed no model ids that the ${recipe.parse} parser reads`
      : source === 'file' ? `${what}: no model ids that the ${recipe.parse} parser reads${recipe.filter ? ` where ${recipe.filter.key} is ${JSON.stringify(recipe.filter.equals)}` : ''}`
        : `${what}: lists no model ids`;
    return { status: 'failed', models: [], reason: `${none}${rejected}` };
  }
  return {
    status: 'listed', source, models, dropped: parsed.length - usable.length, capped: usable.length > LIST_MAX_MODELS,
    ...(tally.columns ? { columns: tally.columns } : {}), ...(source === 'command' && recipe.columns ? { columnFaults: tally.columnFaults } : {}),
  };
}

/** The listing for a `file` or `static` source: the same read, the same id filter and the same caps as `listHarnessModels`, but
 * synchronous, and it starts no process and calls no network. A `command` source is not read here: it answers `failed`. Read only. */
function listLocalModels({ descriptor, binaryPath, env, homeDir }: { descriptor: any; binaryPath?: string | null; env?: any; homeDir?: string }): ModelListing {
  const found = recipeOf(descriptor, binaryPath);
  if ('done' in found) return found.done;
  if (found.source === 'command') return { status: 'failed', models: [], reason: `${found.what}: a command source is not run here` };
  const tally: ParseTally = { columnFaults: 0 };
  const local = readLocal(found, tally, env, homeDir);
  return 'done' in local ? local.done : listingOf(local.parsed, found, tally);
}

/** The listing for one worker descriptor (`harness.worker`). `binaryPath` is the binary found on the caller's PATH: with
 * none, nothing starts or is read and the result is `failed` (not installed). A `command` source calls
 * `execImpl(file, args, { timeout, env, cwd })` with that path and the caller's `env` and `cwd`; it resolves with stdout or
 * rejects, and the default is the tool probe. A `file` source reads `~/...` under `homeDir` (default: the `HOME` of `env`);
 * a `static` source returns the recipe's own list; neither starts a process. A failure (not installed, not logged in,
 * offline, timeout, a missing or oversized or wrong-shape file, no models) is a `failed` result with a reason, never a throw. */
async function listHarnessModels({ descriptor, execImpl, binaryPath, env, cwd, homeDir, timeoutMs = LIST_TIMEOUT_MS }: { descriptor: any; execImpl?: any; binaryPath?: string | null; env?: any; cwd?: string; homeDir?: string; timeoutMs?: number }): Promise<ModelListing> {
  const found = recipeOf(descriptor, binaryPath);
  if ('done' in found) return found.done;
  const { recipe, source, parse, binary, what } = found;
  const tally: ParseTally = { columnFaults: 0 };
  let parsed: ListedModel[];
  if (source !== 'command') {
    const local = readLocal(found, tally, env, homeDir);
    if ('done' in local) return local.done;
    parsed = local.parsed;
  } else {
    const run = execImpl || require('../../install/tool-lifecycle.ts').probeExec;
    let stdout: string;
    try {
      stdout = String(await run(binaryPath, recipe.argv, { encoding: 'utf8', stdio: 'pipe', timeout: timeoutMs, maxBuffer: LIST_MAX_BYTES, env, cwd }) ?? '');
    } catch (error: any) {
      const why = error?.code === 'ENOENT' ? `${binary} is not installed`
        : error?.code === 'EMAXBUFFER' ? `more than ${LIST_MAX_BYTES / 1024} KiB of output; the command was stopped`
        : error?.code === 'ETIMEDOUT' ? `no answer within ${timeoutMs / 1000} s (a login prompt or a slow start can do this)`
          : `the command failed (${String(error?.message || error).split('\n')[0]})`;
      return { status: 'failed', models: [], reason: `${what}: ${why}` };
    }
    if (Buffer.byteLength(stdout, 'utf8') > LIST_MAX_BYTES) return { status: 'failed', models: [], reason: `${what}: more than ${LIST_MAX_BYTES / 1024} KiB of output` };
    parsed = parse(stdout, tally);
  }
  return listingOf(parsed, found, tally);
}

module.exports = { FILE_MAX_BYTES, LIST_MAX_BYTES, LIST_MAX_MODELS, LIST_TIMEOUT_MS, listHarnessModels, listLocalModels };
