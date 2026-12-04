'use strict';

// The one place the model-catalogue suggestions are worded (182), so `models --action list`, `models --action sync` and
// `doflow doctor` say the same thing. A finding is one of three kinds, each about one harness:
//   `{ harness, new, removed, toEnable }`  models the harness lists now that the catalogue does not hold (or the reverse), found before a sync
//   `{ harness, ageDays }`                 a catalogue entry read by running a command, last synced longer ago than a command source is trusted
//   `{ harness, pending }`                 models a sync reported new that `models.enabled` does not yet match
// Text only: no file is read here and nothing is run.

/** At most this many ids are named in a line; the rest are counted. */
const NAMED_MAX = 8;

export interface Finding {
  harness: string;
  new?: string[];
  removed?: string[];
  /** The `new` keys that `--enable-new` would enable (those `models.enabled` does not already match). */
  toEnable?: string[];
  ageDays?: number;
  pending?: string[];
}

/** The sync command for one harness. */
const syncCommand = (harness: string): string => `doflow models --action sync --harness ${harness}`;
/** The sync command for one harness that also enables the models it reports new. */
const enableCommand = (harness: string): string => `${syncCommand(harness)} --enable-new`;

const count = (keys: string[]): string => `${keys.length} ${keys.length === 1 ? 'model' : 'models'}`;
const named = (keys: string[]): string => (keys.length > NAMED_MAX ? `${keys.slice(0, NAMED_MAX).join(', ')}, and ${keys.length - NAMED_MAX} more` : keys.join(', '));

/** The sentence for one finding, or an empty string when it holds nothing to say. */
function suggestionLine(finding: Finding): string {
  const { harness } = finding;
  if (typeof finding.ageDays === 'number') return `${harness}: last synced ${finding.ageDays} ${finding.ageDays === 1 ? 'day' : 'days'} ago; run: ${syncCommand(harness)}`;
  if (finding.pending?.length) return `${harness}: ${count(finding.pending)} not yet enabled (${named(finding.pending)}). Run: ${enableCommand(harness)}`;
  const gained = finding.new ?? [];
  const lost = finding.removed ?? [];
  const parts = [gained.length ? `${count(gained)} not in your catalogue (${named(gained)})` : '', lost.length ? `${count(lost)} no longer listed (${named(lost)})` : ''].filter(Boolean);
  if (parts.length === 0) return '';
  return `${harness}: ${parts.join(' and ')}. Run: ${syncCommand(harness)}${finding.toEnable?.length ? ' (add --enable-new to also allow them)' : ''}`;
}

/** The sentences for `findings`, in order, none empty. */
const suggestionLines = (findings: Finding[]): string[] => findings.map(suggestionLine).filter(Boolean);

module.exports = { NAMED_MAX, syncCommand, enableCommand, suggestionLine, suggestionLines };
