'use strict';

// Finds out, before a sync, that a harness's model list has moved on from the catalogue (182), for what is cheap and safe to
// read: a `file` or `static` source is read again exactly as `listHarnessModels` reads it (same read-only file read, same id
// filter, same caps, same refusals) with no process and no network, and compared with the catalogue entry's `offeredModels`.
// A `command` source is never run (agy asks the network): only the age of its entry's `lastSyncedAt` is reported, once it is over
// `COMMAND_STALE_DAYS`. A harness never synced, not on PATH, whose recipe lists nothing, or whose read fails gives nothing: never an
// error. Writes nothing.

const { workerEntries, modelKey } = require('./catalogue.ts');
const { listLocalModels } = require('./list-models.ts');
const { findOnPath } = require('../worker/readiness.ts');
const { enabledIn } = require('../worker/model-choice.ts');
import type { Finding } from './suggest-text.ts';

/** A command source cannot be read again without running the harness's CLI, so the catalogue entry's age is all that is known:
 * past this many days the entry is reported as old. Not a setting. */
const COMMAND_STALE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** What one harness's check found: models gained or lost since the catalogue entry, or the age of a command source's entry. */
export type Detection = Finding & ({ new: string[]; removed: string[]; toEnable: string[] } | { ageDays: number });

/** The finding for one harness, or null. May throw: the caller treats a throw as nothing found. */
function detectOne(id: string, worker: any, entry: any, { env, cwd, homeDir, allowed, now }: { env: any; cwd: string; homeDir?: string; allowed: string[]; now: number }): Detection | null {
  const recipe = worker?.modelList;
  if (recipe?.status !== 'supported') return null;
  const before: any[] = Array.isArray(entry?.offeredModels) ? entry.offeredModels : [];
  // The same baseline a sync compares with (`diffOffered`): a list the catalogue holds (a stale one too), not an empty or never-read one.
  if (before.length === 0 || entry?.modelList?.status === 'none-recorded') return null;
  const binary = worker?.cli?.binary;
  const binaryPath: string | null = typeof binary === 'string' ? findOnPath(binary, env, process.platform, cwd) : null;
  if (!binaryPath) return null;

  if (!Object.hasOwn(recipe, 'file') && !Object.hasOwn(recipe, 'static')) {
    const at = Date.parse(String(entry?.lastSyncedAt ?? ''));
    if (Number.isNaN(at)) return null;
    const age = (now - at) / DAY_MS;
    return age > COMMAND_STALE_DAYS ? { harness: id, ageDays: Math.floor(age) } : null;
  }

  const listing = listLocalModels({ descriptor: worker, binaryPath, env, homeDir });
  if (listing.status !== 'listed') return null;
  const was = new Set<string>(before.map(modelKey));
  const is = new Map<string, any>(listing.models.map((model: any) => [modelKey(model), model]));
  const added = [...is].filter(([key]) => !was.has(key));
  const removed = [...was].filter((key) => !is.has(key));
  if (added.length === 0 && removed.length === 0) return null;
  return {
    harness: id,
    new: added.map(([key]) => key),
    removed,
    toEnable: added.filter(([, model]) => !enabledIn(allowed, model.id, model.provider ?? null, worker)).map(([key]) => key),
  };
}

/**
 * For each harness the catalogue holds, what a sync would find different, as far as it can be known without running anything.
 * `catalogue` is the read catalogue (null: nothing is found); `allowed` is the `models.enabled` list, which decides `toEnable`;
 * `homeDir` is where a `file` source is read (default: the `HOME` of `env`); `now` is the time in milliseconds. In worker order.
 * Read only: no process, no network, no write.
 */
function detectNewModels({ registry, catalogue, env = process.env, homeDir, projectRoot, view, allowed = [], now = Date.now() }: any = {}): Detection[] {
  const held = catalogue?.harnesses;
  if (!held || typeof held !== 'object') return [];
  let workers: any[];
  try { workers = workerEntries({ registry, env, projectRoot, view }); } catch { return []; }
  const cwd = projectRoot ?? process.cwd();
  const found: Detection[] = [];
  for (const { id, worker } of workers) {
    if (!Object.hasOwn(held, id)) continue;
    try {
      const detection = detectOne(id, worker, held[id], { env, cwd, homeDir, allowed, now });
      if (detection) found.push(detection);
    } catch { /* a harness that cannot be checked gives nothing */ }
  }
  return found;
}

module.exports = { COMMAND_STALE_DAYS, detectNewModels };
