'use strict';

// `doflow models --action sync --enable-new` (182): appends the models a sync found new to the USER layer's `models.enabled`.
// It writes through the same path as `doflow config set models.enabled <json> --layer user` (config-write.ts: the layer file,
// the resolver's own verdict on the value, `writeLayer` with its lock, its `expect` check and its backup), so every refusal
// of that command is a refusal here. It never writes a project or local layer, never removes an entry and never touches
// `workers.models`. A refusal or a failed write leaves the file as it was and gives the `config set` command that would do it.

const path = require('node:path');
const nodeFs = require('node:fs');
const { enabledIn } = require('../worker/model-choice.ts');
const { readLayerFile } = require('../settings/files.ts');
const { writeLayer } = require('../settings/write.ts');
const { loadSettingsRegistry } = require('../settings/registry.ts');
const { clearSettingsCache } = require('../settings/resolve.ts');

const KEY = 'models.enabled';
const LAYER = 'user';
/** A write that finds the file changed since it was read is judged again, this many times in all. */
const WRITE_ATTEMPTS = 3;

export interface NewModel { id: string; provider?: string | null; worker: any }
export type EnableResult =
  | { ok: true; file: string; added: string[]; present: string[] }
  | { ok: false; reason: string; command: string | null; wanted: string[] };

/** The entry that makes `model` usable on its harness: the composed `provider + separator + id` where the descriptor puts the
 * provider in the id, else the bare id. */
function entryFor(model: NewModel): string {
  const provider = model.worker?.provider;
  return model.provider && provider?.status === 'supported' && provider.via === 'id-prefix' ? model.provider + provider.separator + model.id : model.id;
}

/** The `config set` command that sets `models.enabled` to `list` at the user layer. Ids are model ids (no quote), so single quotes hold. */
const commandFor = (list: string[]): string => `doflow config set ${KEY} '${JSON.stringify(list)}' --layer ${LAYER}`;

/**
 * Appends the entries `models` need, in order and once, to the user layer's `models.enabled`. A model that `enabledIn` already
 * finds in the file's list is skipped (`present`). Returns the entries appended (`added`, possibly none), or the reason nothing
 * was written with the command that would do it (`command` is null when the file could not be read, because a command built
 * without its current list could remove entries).
 */
function enableNewModels({ models, env = process.env, projectRoot = process.cwd(), fsImpl = nodeFs }: { models: NewModel[]; env?: any; projectRoot?: string; fsImpl?: any }): EnableResult {
  const wanted = [...new Set(models.map(entryFor))];
  const refuse = (reason: string, command: string | null = null): EnableResult => ({ ok: false, reason, command, wanted });
  try {
    const { layerFile, layerEntry } = require('../settings/config-write.ts');
    const loaded = loadSettingsRegistry({ fsImpl });
    if (!loaded.ok) return refuse(`the settings registry is invalid: ${loaded.detail}`);
    const { registry } = loaded;
    const where = layerFile(LAYER, env, path.resolve(projectRoot), fsImpl);
    if ('error' in where) return refuse(where.error);
    const { file } = where;

    for (let attempt = 1; ; attempt += 1) {
      const read = readLayerFile(file, { registry, fsImpl, includeDocument: true });
      if (read.status === 'invalid') return refuse(`${file} ${read.reason}; fix or remove it first`);
      const document = read.status === 'ok' && read.document !== null && typeof read.document === 'object' ? read.document : {};
      const current = Object.hasOwn(document, KEY) ? document[KEY] : [];
      if (!Array.isArray(current) || current.some((item: unknown) => typeof item !== 'string')) return refuse(`${KEY} in ${file} is not a list of model names`);
      const present: string[] = [];
      const added: string[] = [];
      for (const model of models) {
        const entry = entryFor(model);
        // An entry added earlier in this run (two harnesses can share a bare id) is neither added again nor reported as present.
        if (added.includes(entry)) continue;
        if (enabledIn([...current, ...added], model.id, model.provider ?? null, model.worker)) { if (!present.includes(entry)) present.push(entry); }
        else added.push(entry);
      }
      if (added.length === 0) return { ok: true, file, added, present };

      const next = [...current, ...added];
      const fault = layerEntry(registry, KEY, LAYER, file, { ok: true, value: next }, { env, projectRoot: path.resolve(projectRoot), fsImpl, notes: [], read });
      if (fault) return refuse(`${fault.code}: ${fault.message}`, commandFor(next));
      const written = writeLayer({ file, set: { [KEY]: next }, expect: read.status === 'ok' ? read.document : null, backup: true, fsImpl });
      if (!written.ok && written.code === 'changed' && attempt < WRITE_ATTEMPTS) continue;
      if (!written.ok) return refuse(String(written.detail || written.reason || 'the write failed'), commandFor(next));
      clearSettingsCache();
      return { ok: true, file, added, present };
    }
  } catch (error: any) {
    return refuse(`the setting could not be written (${String(error?.message || error).split('\n')[0]})`);
  }
}

module.exports = { enableNewModels, entryFor, commandFor };
