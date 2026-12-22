#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadIndex, loadSources } from './files.ts';
import { judge } from './judge.ts';
import { read } from './read.ts';
import { falseAlarms, LABELS, loadCases, misses, score, wronglyAccused, type Row, type Score } from './score.ts';
import type { Cite, Judged, Verdict } from './types.ts';

const USAGE = `citation-checker check <answer.txt> --sources <sources.json> --index <index.json> [--json]
citation-checker score <cases.json>  --index <index.json>

  check  every citation in the answer, with a verdict. Exit 0 only if all of them were in the sources
  score  run the checker over labelled answers and count its mistakes`;

const VERDICTS: Verdict[] = ['in the sources', 'not in the sources', "doesn't exist", "can't be checked"];
const table = (rows: string[][]): string[] => rows.map(r => r.map((c, i) => (i < r.length - 1 ? c.padEnd(Math.max(...rows.map(x => x[i]!.length))) : c)).join('  ').trimEnd());
const flat = (s: string) => s.replace(/\s+/g, ' ');
const label = (c: Cite, text: string): string => (c.kind === 'article' ? `${c.law} ${c.from}${c.to ? ` to ${c.to}` : ''}` : c.kind === 'ruling' ? [c.court, c.case].filter(Boolean).join(' ') : `"${flat(text.slice(c.at, c.end))}"`);

function report(judged: Judged[], text: string): string {
  if (!judged.length) return 'No citations found. That isn\'t a pass: there was nothing to check.';
  const line = (at: number) => text.slice(0, at).split('\n').length;
  const count = VERDICTS.map(v => [v, judged.filter(j => j.verdict === v).length] as const).filter(([, n]) => n);
  return [...table(judged.map(j => [`line ${line(j.cite.at)}`, j.verdict, label(j.cite, text), j.why])), '',
    `${judged.length} citation${judged.length > 1 ? 's' : ''}: ${count.map(([v, n]) => `${n} ${v}`).join(', ')}`].join('\n');
}

function scoreReport(s: Score): string {
  const columns = [...VERDICTS, 'not found'] as const;
  const list = (title: string, rows: Row[]) => [`${title}: ${rows.length}`, ...rows.map(r => `  ${r.id}  ${r.label}, "${r.quote}" -> ${r.verdict}${r.why ? ` (${r.why})` : ''}`)];
  return [`${s.answers} answers, ${s.rows.length} labelled citations`, '',
    ...table([['label', ...columns], ...LABELS.map(l => [l, ...columns.map(v => String(s.rows.filter(r => r.label === l && r.verdict === v).length))])]), '',
    ...list('Misses (not given, but passed or never noticed)', misses(s)),
    ...list('False alarms (given, but didn\'t pass)', falseAlarms(s)),
    ...list('Wrongly called made up', wronglyAccused(s)),
    `Found without a label: ${s.extra.length}`, ...s.extra.map(e => `  ${e.id}  "${e.quote}" -> ${e.verdict}`)].join('\n');
}

function main(): number {
  const { values: v, positionals: [cmd, file, ...rest] } = parseArgs({ allowPositionals: true, options: { sources: { type: 'string' }, index: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean' } } });
  if (v.help) return console.log(USAGE), 0;
  if (!file || rest.length || !v.index || !(cmd === 'score' || (cmd === 'check' && v.sources))) throw new Error(USAGE);
  const ix = loadIndex(v.index);
  if (cmd === 'score') {
    const s = score(loadCases(file), ix);
    console.log(scoreReport(s));
    return misses(s).length || falseAlarms(s).length || wronglyAccused(s).length ? 2 : 0;
  }
  const sources = loadSources(v.sources!, ix), text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n').normalize('NFC');
  const judged = read(text, ix).map(c => judge(c, sources, ix));
  console.log(v.json ? JSON.stringify(judged.map(j => ({ at: j.cite.at, text: text.slice(j.cite.at, j.cite.end), verdict: j.verdict, why: j.why })), null, 1) : report(judged, text));
  return judged.length && judged.every(j => j.verdict === 'in the sources') ? 0 : 2;
}

try { process.exitCode = main(); } catch (e) { console.error((e as Error).message); process.exitCode = 1; }
