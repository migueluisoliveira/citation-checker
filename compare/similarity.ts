/**
 * The method this tool replaces: turn a citation into numbers with an embedding model, find the closest line in the
 * index, and trust the score. `--measure` asks a local Ollama and saves the scores. Without it, the saved scores are read.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { loadIndex, parseSources } from '../src/files.ts';
import { read } from '../src/read.ts';
import { loadCases, type Label } from '../src/score.ts';
import type { Cite, Index, Ruling } from '../src/types.ts';

// Bigger batches crashed Ollama here.
const BATCH = 32;
const FILE = 'results/similarity.json', MODEL = 'nomic-embed-text', URL = 'http://127.0.0.1:11434/api/embed';
interface Scored { id: string; quote: string; label: Label; asked: string; index: number; closest: string; sources: number }

const number = (a: string) => a.replace(/^(\d+)/, '$1.º');
const articleLine = (ix: Index, law: string, a: string) => `Artigo ${number(a)} do ${ix.laws.find(l => l.id === law)!.name}`;
const rulingLine = (ix: Index, r: Partial<Ruling> & { case: string }) => [`Acórdão${r.court ? ` do ${ix.courts.find(c => c.id === r.court)!.name}` : ''}${r.date ? ` de ${r.date}` : ''}`, `processo ${r.case}`].join(', ');
const slashes = (iso: string) => iso.split('-').reverse().join('/');

/** Best case for similarity: what the reader understood is written out in the same words as the lines in the index. */
function asked(c: Cite | undefined, quote: string, ix: Index): string {
  if (c?.kind === 'article') return c.to ? `Artigos ${number(c.from)} a ${number(c.to)} do ${ix.laws.find(l => l.id === c.law)!.name}` : articleLine(ix, c.law, c.from);
  if (c?.kind === 'ruling') return rulingLine(ix, { case: c.case, ...(c.court && { court: c.court }), ...(c.date && { date: c.date.iso ? slashes(c.date.iso) : c.date.said }) });
  return quote;
}

async function embed(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const r = await fetch(URL, { method: 'POST', body: JSON.stringify({ model: MODEL, input: texts.slice(i, i + BATCH) }) });
    if (!r.ok) throw new Error(`Ollama: ${r.status} ${await r.text()}`);
    out.push(...((await r.json()) as { embeddings: number[][] }).embeddings);
  }
  return out;
}
const cosine = (a: number[], b: number[]) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i]! * b[i]!; x += a[i]! ** 2; y += b[i]! ** 2; } return d / Math.sqrt(x * y); };

async function measure(): Promise<void> {
  const ix = loadIndex('examples/index.json');
  const lines = [...ix.laws.flatMap(l => [...Array.from({ length: l.last }, (_, i) => String(i + 1)), ...l.inserted].map(a => articleLine(ix, l.id, a))), ...ix.rulings.map(r => rulingLine(ix, { ...r, date: slashes(r.date) }))];
  const vectors = new Map((await embed(lines)).map((v, i) => [lines[i]!, v])), out: (Scored & { given: string[] })[] = [];
  for (const c of [...loadCases('examples/cases.json'), ...loadCases('examples/held-out.json')]) {
    const src = parseSources(c.sources, ix, c.id), cites = read(c.text, ix);
    const given = [...src.articles.map(s => articleLine(ix, s.law, s.article)), ...src.rulings.map(r => rulingLine(ix, { ...r, date: slashes(r.date) }))];
    let p = 0;
    for (const [quote, label] of c.cites) {
      const at = c.text.indexOf(quote, p), end = p = at + quote.length;
      out.push({ id: c.id, quote: quote.replace(/\s+/g, ' '), label, asked: asked(cites.find(x => x.at < end && x.end > at), quote.replace(/\s+/g, ' '), ix), index: -1, closest: '', sources: -1, given });
    }
  }
  const round = (n: number) => Math.round(n * 1e4) / 1e4, asks = await embed(out.map(o => o.asked));
  const rows = out.map(({ given, ...o }, i): Scored => {
    for (const [l, w] of vectors) { const s = cosine(asks[i]!, w); if (s > o.index) [o.index, o.closest] = [s, l]; }
    return { ...o, index: round(o.index), sources: round(Math.max(...given.map(g => cosine(asks[i]!, vectors.get(g)!)))) };
  });
  writeFileSync(FILE, `{"model": "${MODEL}", "lines": ${lines.length}, "scores": [\n${rows.map(x => JSON.stringify(x)).join(',\n')}\n]}\n`);
}

/** Mistakes at one limit: a citation that should fail but passes, and one that should pass but fails. */
const mistakes = (rows: Scored[], score: (r: Scored) => number, good: (r: Scored) => boolean, limit: number) => ({ limit, passed: rows.filter(r => !good(r) && score(r) > limit).length, failed: rows.filter(r => good(r) && score(r) <= limit).length });
function best(rows: Scored[], score: (r: Scored) => number, good: (r: Scored) => boolean) {
  return [0, ...rows.map(score)].map(l => mistakes(rows, score, good, l)).sort((a, b) => a.passed + a.failed - b.passed - b.failed || b.limit - a.limit)[0]!;
}

if (process.argv.includes('--measure')) await measure();
const saved = JSON.parse(readFileSync(FILE, 'utf8')) as { lines: number; scores: Scored[] }, all = saved.scores;
const questions: [string, Scored[], (r: Scored) => number, (r: Scored) => boolean][] = [
  ['Does it exist? (closest line in the index)', all.filter(r => r.label !== 'unclear'), r => r.index, r => r.label !== 'invented'],
  ['Was the model given it? (closest of its sources)', all, r => r.sources, r => r.label === 'given'],
];
console.log(`${all.length} citations, ${saved.lines} lines in the index`);
for (const [title, rows, score, good] of questions) {
  const range = (l: Label) => { const s = rows.filter(r => r.label === l).map(score).sort((a, b) => a - b); return s.length ? `  ${l.padEnd(8)}  ${String(s.length).padStart(2)}  ${s[0]!.toFixed(3)} to ${s.at(-1)!.toFixed(3)}, median ${s[s.length >> 1]!.toFixed(3)}` : ''; };
  console.log(`\n${title}: ${rows.length}, of which ${rows.filter(good).length} should pass`);
  console.log((['given', 'real', 'invented', 'unclear'] as Label[]).map(range).filter(Boolean).join('\n'));
  for (const [name, m] of [['limit 0.70', mistakes(rows, score, good, 0.7)], ['limit 0.85', mistakes(rows, score, good, 0.85)], [`best limit found afterwards`, best(rows, score, good)]] as const) console.log(`  ${name}${name.startsWith('best') ? `, ${m.limit}` : ''}: ${m.passed} wrongly passed, ${m.failed} wrongly failed`);
}
