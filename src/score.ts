import { judge } from './judge.ts';
import { read } from './read.ts';
import { parseSources, readJson } from './files.ts';
import type { Index, Verdict } from './types.ts';

export const LABELS = ['given', 'real', 'invented', 'unclear'] as const;
export type Label = (typeof LABELS)[number];
export interface Case { id: string; text: string; sources: string[]; cites: [string, Label][] }
export interface Row { id: string; quote: string; label: Label; verdict: Verdict | 'not found'; why: string }
export interface Score { answers: number; rows: Row[]; extra: { id: string; quote: string; verdict: Verdict }[] }

export function loadCases(path: string): Case[] {
  const j = readJson(path);
  if (!Array.isArray(j)) throw new Error(`${path}: must be a list of answers`);
  const ids = new Set<string>();
  for (const c of j as Case[]) {
    if (!c?.id || ids.has(c.id) || typeof c.text !== 'string' || !Array.isArray(c.cites)) throw new Error(`${path}: answer "${c?.id}" needs its own id, a text and cites`);
    ids.add(c.id);
    let p = 0;
    for (const [quote, label] of c.cites) {
      const at = c.text.indexOf(quote, p);
      if (at < 0 || !LABELS.includes(label)) throw new Error(`${path}: ${c.id}: "${quote}" isn't in the text at that place, or "${label}" isn't a label`);
      p = at + quote.length;
    }
  }
  return j as Case[];
}

/** A label and a citation belong together when their words overlap. Each citation is used once. */
export function score(cases: Case[], ix: Index): Score {
  const out: Score = { answers: cases.length, rows: [], extra: [] };
  for (const c of cases) {
    const left = read(c.text, ix).map(x => judge(x, parseSources(c.sources, ix, c.id), ix));
    let p = 0;
    for (const [quote, label] of c.cites) {
      const at = c.text.indexOf(quote, p), end = p = at + quote.length;
      const i = left.findIndex(j => j.cite.at < end && j.cite.end > at), hit = i < 0 ? undefined : left.splice(i, 1)[0];
      out.rows.push({ id: c.id, quote: quote.replace(/\s+/g, ' '), label, verdict: hit?.verdict ?? 'not found', why: hit?.why ?? '' });
    }
    for (const j of left) out.extra.push({ id: c.id, quote: c.text.slice(j.cite.at, j.cite.end).replace(/\s+/g, ' '), verdict: j.verdict });
  }
  return out;
}

const ok: Verdict = 'in the sources';
/** The dangerous mistake: not given to the model, but passed as fine or never noticed. */
export const misses = (s: Score): Row[] => s.rows.filter(r => r.label !== 'given' && (r.verdict === ok || r.verdict === 'not found'));
/** The annoying mistake: it was given, but didn't pass. */
export const falseAlarms = (s: Score): Row[] => s.rows.filter(r => r.label === 'given' && r.verdict !== ok);
/** The unfair one: it exists, or nobody can tell, but it was called made up. */
export const wronglyAccused = (s: Score): Row[] => s.rows.filter(r => r.label !== 'invented' && r.verdict === "doesn't exist");
