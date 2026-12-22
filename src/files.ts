import { readFileSync } from 'node:fs';
import { CASE } from './read.ts';
import type { Index, Ruling, Sources } from './types.ts';

const isObject = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isTexts = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText);
/** Round trip, because Date.parse accepts 2026-02-31 and moves it to March. */
export const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const isCase = (v: unknown): v is string => typeof v === 'string' && new RegExp(`^${CASE}$`).test(v);

export function readJson(path: string): unknown {
  const text = readFileSync(path, 'utf8');
  try { return JSON.parse(text); } catch (e) { throw new Error(`${path} isn't valid JSON: ${(e as Error).message}`); }
}

const needer = (path: string) => (ok: unknown, why: string): void => { if (!ok) throw new Error(`${path}: ${why}`); };

export function loadIndex(path: string): Index {
  const j = readJson(path), need = needer(path);
  need(isObject(j) && isDate(j.asOf) && ['laws', 'courts', 'rulings'].every(k => Array.isArray(j[k])), 'needs asOf (YYYY-MM-DD), laws, courts and rulings');
  const ix = j as unknown as Index, ids = new Set<string>(), names = new Set<string>();
  for (const x of [...ix.laws, ...ix.courts]) {
    need(isObject(x) && /^[A-Z]{2,6}$/.test(x.id) && isText(x.name) && isTexts(x.short) && isText(x.source), `"${x?.id}" needs an id in capitals, a name, short names and a source`);
    need(!ids.has(x.id), `${x.id} is listed twice`);
    ids.add(x.id);
    // One name for two laws would tie a citation to whichever came first.
    for (const n of [x.name, ...x.short]) { need(!names.has(n), `"${n}" is a name of two entries`); names.add(n); }
  }
  for (const l of ix.laws) {
    // "complete" is what turns a missing article into "doesn't exist", so it's never assumed.
    need(typeof l.complete === 'boolean', `${l.id}: complete must be true or false`);
    need(Number.isInteger(l.last) && l.last > 0 && Array.isArray(l.inserted) && l.inserted.every(a => /^\d+-[A-Z]{1,2}$/.test(a)), `${l.id}: needs last (a number) and inserted (such as "14-A")`);
  }
  for (const r of ix.rulings) need(isObject(r) && ix.courts.some(c => c.id === r.court) && isCase(r.case) && isDate(r.date), `ruling "${r?.case}" needs a listed court, a case number and a real date`);
  return ix;
}

export function parseSources(list: unknown, ix: Index, where: string): Sources {
  const need = needer(where), out: Sources = { articles: [], rulings: [] };
  need(isTexts(list), 'the sources must be a list such as ["CT 351", "STJ 2069/22.8T8BRG.S1 2026-12-17"]');
  for (const s of list as string[]) {
    const [id, what, date, ...rest] = s.split(' ');
    const law = ix.laws.some(l => l.id === id), court = ix.courts.some(c => c.id === id);
    need(law || court, `"${s}": "${id}" isn't a law or court in the index`);
    if (law) {
      need(/^\d+(-[A-Z]{1,2})?$/.test(what ?? '') && !date, `"${s}" must be a law and one article, such as "CT 351" or "CC 1682-A"`);
      out.articles.push({ law: id!, article: what! });
    } else {
      need(isCase(what) && isDate(date) && !rest.length, `"${s}" must be a court, a case number and a date`);
      out.rulings.push({ court: id!, case: what!, date: date! } satisfies Ruling);
    }
  }
  return out;
}

export const loadSources = (path: string, ix: Index): Sources => parseSources(readJson(path), ix, path);
