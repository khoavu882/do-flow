'use strict';

/**
 * Cross-file consistency of a feature's design files against its decision register (FU-cs52jk).
 *
 * Opt-in and advisory: `validate --check=consistency` calls it through `decision --action
 * consistency`, and its warnings never change an exit code. Two checks, both over the design,
 * specs and data-model files (the documents `decision --action compact --mode closed-points`
 * treats as design files):
 *
 *   stale-value     a decision DEC-y that supersedes or narrows DEC-x states a number+unit with the
 *                   same unit as one of DEC-x's but another number; a design line that still says
 *                   DEC-x's pair is reported. Backticked literals count only when DEC-x is wholly
 *                   superseded by DEC-y.
 *   count-mismatch  the same plural noun counted with different numbers across the files
 *                   ("22 tables" here, "tables: 21" there).
 *
 * Lines inside code fences, HTML comments and the History section are not read, and a line that
 * names the replacing decision is about the change, not a stale statement.
 */

const nodeFs = require('node:fs');
const path = require('node:path');
const { HISTORY_HEADING } = require('./history-compactor.ts');

const DESIGN_KEYS = ['design', 'specs', 'data_model'];
const ID_TOKEN = /[A-Za-z]+-\d+/g;
const ANY_H2 = /^## /;
// A number that is not part of an id, a version or a decimal, then its unit word or %.
const NUMBER_UNIT = /(?<![\w.-])(\d+)(?:\s+|(?=%))([A-Za-z]+|%)/g;
const COUNT_AFTER = /(?<![\w.-])(\d+)\s+([A-Za-z][A-Za-z-]*s)\b/g;
const COUNT_BEFORE = /\b([A-Za-z][A-Za-z-]*s):\s*(\d+)\b/g;
// Plural nouns that measure rather than count: a differing number there is a value, not a miscount.
const MEASURE = new Set(['milliseconds', 'seconds', 'minutes', 'hours', 'days', 'weeks', 'months', 'years', 'bytes', 'kilobytes', 'megabytes', 'gigabytes', 'chars', 'characters']);

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const unitKey = (unit: string): string => { const u = unit.toLowerCase(); return u.length > 2 && u.endsWith('s') ? u.slice(0, -1) : u; };

/** The `{ n, unit, text }` number+unit pairs of a statement, with id tokens (DEC-001) left out. */
function pairsOf(statement: string): Array<{ n: string; unit: string; text: string }> {
  const out: Array<{ n: string; unit: string; text: string }> = [];
  for (const m of String(statement).replace(ID_TOKEN, ' ').matchAll(NUMBER_UNIT)) out.push({ n: m[1], unit: unitKey(m[2]), text: `${m[1]} ${m[2]}` });
  return out;
}

const literalsOf = (statement: string): string[] => [...String(statement).matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);

/** The lines of a design file that count as text: not in a fence, HTML comment or History section. */
function textLines(content: string): Array<{ line: number; text: string }> {
  const out: Array<{ line: number; text: string }> = [];
  let fence: string | null = null;
  let inComment = false;
  let inHistory = false;
  content.split(/\r?\n/).forEach((raw, i) => {
    if (fence) { if (raw.trim().startsWith(fence)) fence = null; return; }
    const open = /^\s*(```+|~~~+)/.exec(raw);
    if (!inComment && open) { fence = open[1]; return; }
    let text = raw;
    if (inComment) {
      const end = text.indexOf('-->');
      if (end === -1) return;
      text = text.slice(end + 3); inComment = false;
    }
    text = text.replace(/<!--.*?-->/g, '');
    const start = text.indexOf('<!--');
    if (start !== -1) { text = text.slice(0, start); inComment = true; }
    if (ANY_H2.test(text)) inHistory = HISTORY_HEADING.test(text);
    if (!inHistory && text.trim() !== '') out.push({ line: i + 1, text });
  });
  return out;
}

/** `decisions` is the register's decision list (the caller reads it with its own reader), or [] without a register. */
function checkConsistency({ featureDir, repoRoot, paths, decisions = [], fsImpl = nodeFs }: any): { warnings: any[]; files: string[]; checkedDecisions: number } {
  const files: Array<{ rel: string; lines: Array<{ line: number; text: string }> }> = [];
  for (const key of DESIGN_KEYS) {
    if (!paths || !paths[key]) continue;
    const file = path.resolve(repoRoot, paths[key]);
    if (!fsImpl.existsSync(file)) continue;
    files.push({ rel: path.relative(featureDir, file).split(path.sep).join('/'), lines: textLines(fsImpl.readFileSync(file, 'utf8')) });
  }
  const warnings: any[] = [];

  // stale-value: one pass per link DEC-y -> DEC-x of kind supersedes or narrows.
  const byId = new Map(decisions.map((d: any) => [d.id, d]));
  for (const y of decisions) {
    for (const kind of ['supersedes', 'narrows']) {
      for (const xId of y[kind] || []) {
        const x: any = byId.get(xId);
        if (!x) continue;
        const yPairs = pairsOf(y.statement);
        const stale = pairsOf(x.statement).flatMap((p) => {
          if (yPairs.some((q) => q.unit === p.unit && q.n === p.n)) return [];
          const now = yPairs.find((q) => q.unit === p.unit);
          const unitRe = p.unit === '%' ? '%' : `${escapeRe(p.unit)}s?\\b`;
          return now ? [{ re: new RegExp(`(?<![\\w.-])${p.n}(?:\\s+|(?=%))${unitRe}`, 'i'), value: p.text, current: now.text }] : [];
        });
        const lits = kind === 'supersedes' && x.status === 'superseded' && x.supersededBy === y.id
          ? literalsOf(x.statement).filter((l) => !literalsOf(y.statement).includes(l)).map((l) => ({ re: new RegExp(`\`${escapeRe(l)}\``), value: `\`${l}\``, current: null as string | null }))
          : [];
        for (const f of files) {
          for (const { line, text } of f.lines) {
            if (text.includes(y.id)) continue;
            for (const s of [...stale, ...lits]) {
              if (!s.re.test(text)) continue;
              warnings.push({
                rule: 'stale-value', file: f.rel, line, value: s.value, current: s.current, decision: xId, by: y.id, kind,
                message: `${f.rel}:${line} says ${s.value}, which ${xId} stated; ${y.id}, which ${kind === 'supersedes' ? 'replaces' : 'narrows'} it, ${s.current ? `states ${s.current}` : 'no longer states it'}`,
              });
            }
          }
        }
      }
    }
  }

  // count-mismatch: the same plural noun counted with different numbers across the files.
  const counts = new Map<string, Array<{ file: string; line: number; n: string }>>();
  for (const f of files) {
    for (const { line, text } of f.lines) {
      const seen = new Set<string>();
      const add = (noun: string, n: string) => {
        const key = noun.toLowerCase();
        if (MEASURE.has(key) || seen.has(`${key}:${n}`)) return;
        seen.add(`${key}:${n}`);
        if (!counts.has(key)) counts.set(key, []);
        (counts.get(key) as any[]).push({ file: f.rel, line, n });
      };
      for (const m of text.matchAll(COUNT_AFTER)) add(m[2], m[1]);
      for (const m of text.matchAll(COUNT_BEFORE)) add(m[1], m[2]);
    }
  }
  for (const [noun, found] of counts) {
    if (new Set(found.map((c) => c.n)).size < 2) continue;
    for (const c of found) {
      warnings.push({ rule: 'count-mismatch', file: c.file, line: c.line, noun, value: c.n, message: `${c.file}:${c.line} counts ${noun} as ${c.n}; elsewhere: ${[...new Set(found.filter((o) => o.n !== c.n).map((o) => `${o.file}:${o.line} says ${o.n}`))].join(', ')}` });
    }
  }
  return { warnings, files: files.map((f) => f.rel), checkedDecisions: decisions.length };
}

module.exports = { checkConsistency };
