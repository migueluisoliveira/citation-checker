import type { ArticleCite, Cite, Index, Judged, Law, Ruling, RulingCite, Sources, Verdict } from './types.ts';

const say = (cite: Cite, verdict: Verdict, why = ''): Judged => ({ cite, verdict, why });
const exists = (l: Law, a: string): boolean => (a.includes('-') ? l.inserted.includes(a) : Number(a) >= 1 && Number(a) <= l.last);
const day = (iso: string): string => iso.split('-').reverse().join('/');

function missing(l: Law, a: string): string {
  const base = a.split('-')[0]!, near = l.inserted.filter(x => x.startsWith(`${base}-`));
  if (!a.includes('-') || Number(base) > l.last) return `the last article of the ${l.id} is ${l.last}`;
  return near.length ? `after ${base} the ${l.id} only has ${near.join(', ')}` : `the ${l.id} has no lettered article after ${base}`;
}

function article(c: ArticleCite, src: Sources, ix: Index): Judged {
  const law = ix.laws.find(l => l.id === c.law)!, given = (a: string) => src.articles.some(s => s.law === c.law && s.article === a);
  // The index doesn't know paragraphs, so the output says that this part wasn't checked.
  const note = c.paragraph ? 'the paragraph itself wasn\'t checked' : '';
  const ends = c.to ? [c.from, c.to] : [c.from];
  const lost = ends.find(a => !given(a) && !exists(law, a));
  if (lost) return law.complete ? say(c, "doesn't exist", missing(law, lost)) : say(c, "can't be checked", `no article ${lost} in the index, but its list of the ${law.id} isn't complete`);
  if (!c.to) return given(c.from) ? say(c, 'in the sources', note) : say(c, 'not in the sources', 'it exists, but the model wasn\'t given it');
  const [a, b] = ends.map(x => parseInt(x)) as [number, number];
  if (b <= a) return say(c, "can't be checked", 'the range runs backwards');
  const all = Array.from({ length: b - a + 1 }, (_, i) => String(a + i)), had = all.filter(given).length;
  return had === all.length ? say(c, 'in the sources', note) : say(c, 'not in the sources', `the model was given ${had} of these ${all.length} articles`);
}

const section = (s: string): [string, string | undefined] => { const m = /^(.*\.[A-Z]\d+)-(\d+)$/.exec(s); return m ? [m[1]!, m[2]] : [s, undefined]; };
function sameCase(a: string, b: string): boolean {
  const [x, i] = section(a), [y, j] = section(b);
  return x === y && (!i || !j || i === j);
}

function ruling(c: RulingCite, src: Sources, ix: Index): Judged {
  if (c.date && !c.date.iso) return say(c, "doesn't exist", `${c.date.said} isn't a date`);
  if (c.date?.iso) {
    const yy = /\/(\d{2})/.exec(c.case)![1]!, year = Number((yy > ix.asOf.slice(2, 4) ? '19' : '20') + yy);
    if (year > Number(c.date.iso.slice(0, 4))) return say(c, "doesn't exist", `the case is from ${year}, after the date of the ruling`);
  }
  const find = (list: Ruling[]) => list.find(r => sameCase(r.case, c.case));
  const given = find(src.rulings), known = given ?? find(ix.rulings);
  if (!known) {
    const longer = [...src.rulings, ...ix.rulings].find(r => r.case.startsWith(`${c.case}.`));
    return say(c, "can't be checked", longer ? `the number is cut short: the index has ${longer.case}` : 'not in the index, and no list of rulings is complete');
  }
  const wrong = (c.court && c.court !== known.court) || (c.date && c.date.iso !== known.date);
  if (wrong) return say(c, "doesn't exist", `not as written: that case is ${known.court}, ${day(known.date)}`);
  return given ? say(c, 'in the sources') : say(c, 'not in the sources', 'it exists, but the model wasn\'t given it');
}

export function judge(c: Cite, src: Sources, ix: Index): Judged {
  if (c.kind === 'unread') return say(c, "can't be checked", c.why);
  return c.kind === 'article' ? article(c, src, ix) : ruling(c, src, ix);
}
