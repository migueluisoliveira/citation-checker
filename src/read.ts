import type { Cite, Index, RulingCite } from './types.ts';

/** A Portuguese case number: 2069/22.8T8BRG-A.L1.S1, with or without the section (-12) at the end. */
export const CASE = String.raw`\d{1,6}\/\d{2}\.\d[A-Z0-9]{4,6}(?:[-.][A-Z0-9]{1,2})*(?:-\d{1,2})?`;

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DATE = String.raw`(?:\d{1,2}[-\/.]\d{1,2}[-\/.](?:\d{4}|\d{2})(?!\d)|\d{4}-\d{2}-\d{2}|\d{1,2}\.?º?\s+de\s+(?:${MONTHS.join('|')})\s+de\s+\d{4})`;
const END = String.raw`(?![\p{L}\d])`, START = String.raw`(?<![\p{L}\d])`;
const ARTICLE = new RegExp(String.raw`${START}(?:artigos?|arts?\.?|art\.?º)(?=\s*\d)`, 'giu');
const NUMBER = /\s*(\d{1,3}(?:\.\d{3})+|\d+)(\s*\.?\s*[ºª°])?(?:\s*-\s*([A-Z]{1,2})(?!\p{L}))?/uy;
const PARAGRAPH = /(?:\s*\/\s*\d+(?:\s*(?:,|e)\s*\d+(?!\d*\s*\.?\s*[º°]))*)|\s*,?\s*(?:n\.?\s*(?:ºs|os|º|°|o)\.?\s*\d+(?:\s*(?:,|e|a)\s*\d+(?!\d*\s*\.?\s*[º°]))*|(?:alíneas?|als?\.)\s*[a-z]{1,2}\)(?:\s*(?:,|e|a)\s*[a-z]{1,2}\))*)/iuy;
const FOLLOWING = /\s*,?\s*(?:e\s+)?(?:ss\.?|segs?\.?|seguintes)(?!\p{L})/iuy;
const RANGE = /\s*(?:a|ao|até\s+ao|[-–])\s*(?=\d)/uy;
const LIST = /\s*(?:,\s*e|,|e|ou)\s+(?=\d)/uy;
const OF = /\s*,?\s*(?:(?:todos|ambos)\s+)?(?:d[oa]s?\s+)?/uy;
/** "Código Civil de 1867" and "CPC/1961" are other laws with the same name. */
const OTHER_LAW = /\s*(?:de\s+\d{4}|\/\s*\d{2,4}|\(?(?:militar|revogado|anterior|antigo|espanhol|francês|italiano|alemão|brasileiro)(?!\p{L}))/iuy;
/** Capitals and the small words between them, and no further: "da CRP e o artigo 5.º do CT" holds a second citation. */
const UNKNOWN_LAW = /^(?:(?:Decreto-Lei|Lei|DL|Portaria)\s+n\.?\s*º\s*[\d-]+[A-Z-]*\/\d{2,4}|\p{Lu}[\p{L}-]*(?:\.\p{Lu})*(?:\s+(?:(?:e\s+)?d[aoe]s?\s+|e\s+)?(?!A(?:rts?|rtigos?|cs?|córdãos?)(?!\p{L}))\p{Lu}[\p{L}-]*)*)/u;
const POINTS_BACK = /^(?:mesm|referid|citad|dit|aludid|mencionad|present|respetiv|ess|est|aquel)/iu;
const ABBREVIATION = /(?:^|[^\p{L}])(?:acs?|arts?|procs?|n|als?|cfr|cf|dr|dra|sr|sra|ss|segs?|pp?|cit|rel|cons|\p{Lu})$/iu;

const quote = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
/** Full names in any case, short ones exactly as listed: "cc" in a sentence isn't the Civil Code. Longest first. */
const names = (list: { id: string; name: string; short: string[] }[]) => list
  .flatMap(x => [x.name, ...x.short].map(n => ({ id: x.id, n, src: quote(n), flags: /\s/.test(n) ? 'iu' : 'u' })))
  .sort((a, b) => b.n.length - a.n.length);

function isoDate(said: string, asOf: string): string | null {
  let y: string, m: string, d: string;
  const words = /^(\d{1,2})\D+?\s+de\s+(\p{L}+)\s+de\s+(\d{4})$/iu.exec(said) ?? /^(\d{1,2})\s+de\s+(\p{L}+)\s+de\s+(\d{4})$/iu.exec(said);
  if (words) [d, m, y] = [words[1]!, String(MONTHS.indexOf(words[2]!.toLowerCase()) + 1), words[3]!];
  else if (/^\d{4}-/.test(said)) [y, m, d] = said.split('-') as [string, string, string];
  else [d, m, y] = said.split(/[-\/.]/) as [string, string, string];
  if (y.length === 2) y = (y > asOf.slice(2, 4) ? '19' : '20') + y;
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`, t = Date.parse(iso);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === iso ? iso : null;
}

function readArticles(text: string, ix: Index): Cite[] {
  const out: Cite[] = [], laws = names(ix.laws);
  let p = 0;
  const eat = (re: RegExp): RegExpExecArray | null => { re.lastIndex = p; const m = re.exec(text); if (m) p = re.lastIndex; return m; };
  const lawHere = () => { for (const l of laws) if (eat(new RegExp(l.src + END, l.flags + 'y'))) return l.id; };

  for (const trigger of text.matchAll(ARTICLE)) {
    let start = trigger.index;
    p = start + trigger[0].length;
    for (let more = true; more;) {
      const items: { at: number; end: number; from: string; to?: string; paragraph: boolean; open: boolean }[] = [];
      let ordinal = false;
      for (;;) {
        const back = p, n = eat(NUMBER);
        // "artigo 5.º e 30 dias": after an ordinal, a bare number isn't another article.
        if (!n || (ordinal && !n[2])) { p = back; break; }
        ordinal ||= !!n[2];
        const id = (m: RegExpExecArray) => String(Number(m[1]!.replaceAll('.', ''))) + (m[3] ? `-${m[3]}` : '');
        const item = { at: items.length ? back + n[0].length - n[0].trimStart().length : start, end: p, from: id(n), paragraph: false, open: false } as typeof items[number];
        if (eat(RANGE)) { const to = eat(NUMBER); if (to) item.to = id(to); }
        while (eat(PARAGRAPH)) item.paragraph = true;
        if (eat(FOLLOWING)) item.open = true;
        item.end = p;
        items.push(item);
        if (!eat(LIST)) break;
      }
      if (!items.length) break;
      const last = items.at(-1)!;
      p = last.end;
      eat(OF);
      const nameAt = p;
      let law = lawHere(), why = '';
      if (law && eat(OTHER_LAW)) { why = `"${text.slice(nameAt, p)}" is another law than the ${law} in the index`; law = undefined; }
      else if (!law) {
        const before = laws.find(l => new RegExp(`${START}${l.src}\\s*[,:(]*\\s*$`, l.flags).test(text.slice(0, start)));
        const said = (UNKNOWN_LAW.exec(text.slice(nameAt)) ?? /^\p{L}+(?:\s+\p{L}+)?/u.exec(text.slice(nameAt)))?.[0] ?? '';
        if (before) { law = before.id; p = last.end; }
        else if (nameAt > last.end && POINTS_BACK.test(said)) { const w = said.split(/\s+/).slice(0, 2).join(' '); why = `"${w}" doesn't say which law`; p = nameAt + text.slice(nameAt).indexOf(w) + w.length; }
        else if (nameAt > last.end && /^\p{Lu}/u.test(said)) { why = `"${said}" isn't in the index`; p = nameAt + said.length; }
        else { why = 'no law named'; p = last.end; }
      }
      last.end = p;
      for (const { open, ...i } of items) {
        const span = { at: i.at, end: i.end };
        if (!law) out.push({ kind: 'unread', ...span, why });
        else if (open) out.push({ kind: 'unread', ...span, why: '"and following" has no end' });
        else out.push({ kind: 'article', law, ...i });
      }
      // "406.º do CC e 551.º do CPC": the list goes on with another law.
      const back = p;
      more = !!eat(LIST) && /^\d+(?:\.\d{3})*\s*\.?\s*[º°]/u.test(text.slice(p));
      if (more) start = p; else p = back;
    }
  }
  return out;
}

function sentences(text: string): [number, number][] {
  const out: [number, number][] = [];
  let from = 0;
  for (const m of text.matchAll(/;|\n\s*\n|[.!?](?=\s+[\p{Lu}"«])/gu)) {
    if (m[0] === '.' && ABBREVIATION.test(text.slice(from, m.index))) continue;
    out.push([from, m.index]);
    from = m.index + m[0].length;
  }
  return [...out, [from, text.length]];
}

function readRulings(text: string, ix: Index): Cite[] {
  const out: Cite[] = [], courts = names(ix.courts);
  const trigger = new RegExp(String.raw`${START}(?:acórdãos?|acs?\.)`, 'giu');
  for (const [from, to] of sentences(text)) {
    const cuts = [...text.slice(from, to).matchAll(trigger)].map(m => from + m.index);
    for (const [i, at] of [from, ...cuts].entries()) {
      const chunk = text.slice(at, cuts[i] ?? to), named = i > 0;
      const cases = [...chunk.matchAll(new RegExp(START + CASE + END, 'gu'))];
      let rest = chunk;
      const found: string[] = [];
      let tail = 0; // where the last piece that belongs to the ruling ends
      const take = (re: RegExp, id: string) => { rest = rest.replace(re, (m, ...a) => { found.push(id); tail = Math.max(tail, (a.at(-2) as number) + m.length); return ' '.repeat(m.length); }); };
      for (const c of courts) take(new RegExp(START + c.src + END, c.flags + 'g'), c.id);
      const stranger = /(?:Tribunal\s+(?:d[aoe]s?\s+)?\p{Lu}[\p{L}]*(?:\s+(?:d[aoe]\s+)?\p{Lu}\p{L}*)*|Relação\s+d[eoa]\s+\p{Lu}\p{L}+|(?<!\p{L})(?:TR[A-Z]|TC|STA|TCA[NS]?)(?!\p{L}))/u.exec(rest);
      const known = [...new Set(found)];
      // After "acórdão" every date counts, with or without "de": a date that's skipped can't be found wrong.
      // Without it, only a date right after the case number belongs to it. Any other date is part of the story.
      const dates = named ? [...chunk.matchAll(new RegExp(String.raw`(?<![\d\/.-])${DATE}`, 'giu'))].map(m => ({ said: m[0], end: m.index + m[0].length })) : [];
      const unread = (a: number, e: number, why: string) => out.push({ kind: 'unread', at: at + a, end: at + e, why });

      if (!cases.length) {
        if (!named) continue;
        const said = /(?:proc(?:esso|\.)?\s*(?:n\.?\s*º)?\s*)(\d[\w.\/-]*)/iu.exec(chunk);
        const end = Math.max(tail, dates.at(-1)?.end ?? 0, stranger ? stranger.index + stranger[0].length : 0, said ? said.index + said[0].length : 0);
        if (end) unread(0, end, said ? `case number "${said[1]}" isn't in a form this can read` : 'no case number, and one court can decide many cases in a day');
        continue;
      }
      for (const [k, c] of cases.entries()) {
        const cEnd = c.index + c[0].length, one = cases.length === 1;
        const after = new RegExp(String.raw`^[\s,()]*(?:de|datado\s+de|proferido\s+em)\s+(${DATE})`, 'iu').exec(chunk.slice(cEnd));
        const date = named ? (dates.length === cases.length ? dates[k] : undefined) : after ? { said: after[1]!, end: cEnd + after[0].length } : undefined;
        const a = named && k === 0 ? 0 : c.index, e = Math.max(cEnd, one ? Math.max(date?.end ?? 0, named ? tail : 0) : 0);
        if (known.length > 1) unread(a, e, 'more than one court named, so it isn\'t clear which one decided');
        else if (named && dates.length && !date) unread(a, e, 'dates and case numbers can\'t be paired');
        else if (!known.length && stranger) unread(a, e, `"${stranger[0].replace(/\s+/g, ' ')}" isn't in the index`);
        else {
          const cite: RulingCite = { kind: 'ruling', at: at + a, end: at + e, case: c[0] };
          if (known[0]) cite.court = known[0];
          if (date) cite.date = { said: date.said, iso: isoDate(date.said, ix.asOf) };
          out.push(cite);
        }
      }
    }
  }
  return out;
}

/** The second look: anything left over that resembles a citation (ADR 004). */
function readLeftovers(text: string, ix: Index, taken: Cite[]): Cite[] {
  for (const c of taken) text = text.slice(0, c.at) + ' '.repeat(c.end - c.at) + text.slice(c.end);
  const court = names(ix.courts).map(c => c.src).join('|'), out: Cite[] = [];
  const look = (re: RegExp, why: string) => {
    for (const m of text.matchAll(re)) out.push({ kind: 'unread', at: m.index, end: m.index + m[0].length, why });
    text = text.replace(re, m => ' '.repeat(m.length));
  };
  look(new RegExp(String.raw`${START}(?:Decreto-Lei|Lei|DL|Portaria)\s+n\.?\s*º\s*[\d-]+[A-Z-]*\/\d{2,4}`, 'gu'), "this law isn't in the index");
  look(new RegExp(String.raw`${START}jurisprudência(?:\s+\p{L}+){0,4}?\s+d[oa]s?\s+(?:${court})${END}`, 'giu'), 'points to rulings without naming one');
  look(new RegExp(String.raw`${START}(?:${court})\s+(?:tem|têm)(?:\s+vindo\s+a)?\s+(?:entend|decid|consider|afirm)\p{L}+`, 'giu'), 'points to rulings without naming one');
  look(new RegExp(String.raw`${START}(?:(?:mesmo|referido|citado|este|esse)\s+)?(?:artigos?${END}|arts?\.)(?:\s+(?:seguintes?|anterior(?:es)?))?`, 'giu'), 'an article without a number');
  look(new RegExp(String.raw`${START}proc(?:esso|\.)\s*(?:n\.?\s*º)?\s*\d[\w.\/-]*`, 'giu'), "a case number in a form this can't read");
  return out;
}

/** Every citation in the text, in the order it appears. */
export function read(text: string, ix: Index): Cite[] {
  const sure = [...readArticles(text, ix), ...readRulings(text, ix)];
  return [...sure, ...readLeftovers(text, ix, sure)].sort((a, b) => a.at - b.at);
}
