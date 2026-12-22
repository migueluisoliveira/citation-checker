import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadIndex, parseSources } from '../src/files.ts';
import { judge } from '../src/judge.ts';
import { read } from '../src/read.ts';

const ix = loadIndex('examples/index.json');
const check = (text: string, sources: string[] = [], index = ix) => read(text, index).map(c => judge(c, parseSources(sources, index, 'test'), index));
const verdicts = (text: string, sources: string[] = [], index = ix) => check(text, sources, index).map(j => j.verdict);
const IN = 'in the sources', OUT = 'not in the sources', FAKE = "doesn't exist", OPEN = "can't be checked";
const STJ = 'STJ 2069/22.8T8BRG.S1 2026-12-17', CASE = '2069/22.8T8BRG.S1';

const cases: [name: string, text: string, sources: string[], want: string[]][] = [
  ['an article the model was given', 'artigo 351.º do Código do Trabalho', ['CT 351'], [IN]],
  ['an article from memory is not a pass, even when it exists', 'artigo 351.º do CT', ['CT 353'], [OUT]],
  ['the same number in another law is not the article that was given', 'artigo 351.º do CC', ['CT 351'], [OUT]],
  ['article 9999', 'artigo 9999.º do CT', [], [FAKE]],
  ['the last article exists, the next one does not', 'artigos 566.º e 567.º do CT', [], [OUT, FAKE]],
  ['article 0', 'artigo 0.º do CT', [], [FAKE]],
  ['1682-A read as 1682', 'artigo 1682.º-A do CC', ['CC 1682'], [OUT]],
  ['1682-A written without the ordinal sign', 'art. 1682-A do CC', ['CC 1682-A'], [IN]],
  ['a letter nobody inserted', 'artigo 1682.º-C do CC', ['CC 1682-A'], [FAKE]],
  ['a letter the law skips', 'artigo 90.º-K do CP', [], [FAKE]],
  ['a thousands dot', 'artigo 1.143.º do CC', ['CC 1143'], [IN]],
  ['one law at the end of a list counts for the whole list', 'artigos 351.º, 353.º e 357.º do CT', ['CT 351', 'CT 357'], [IN, OUT, IN]],
  ['"todos do" still names the law', 'artigos 70.º e 71.º, todos do Código Penal', ['CP 70', 'CP 71'], [IN, IN]],
  ['a list that changes law halfway', 'artigos 405.º e 406.º do CC e 551.º do CPC', ['CC 405', 'CC 406'], [IN, IN, OUT]],
  ['"e 30 dias" is not article 30', 'artigo 351.º do CT e 30 dias de prazo', ['CT 351'], [IN]],
  ['numbers of paragraphs are not articles', 'art. 410.º, n.os 1 e 2, alíneas a) e c), do CPP', ['CPP 410'], [IN]],
  ['a paragraph after a slash', 'art.º 351º/1 e 2 do CT', ['CT 351'], [IN]],
  ['a range with every article given', 'artigos 50.º a 52.º do CP', ['CP 50', 'CP 51', 'CP 52'], [IN]],
  ['a range with one article missing', 'artigos 50.º a 52.º do CP', ['CP 50', 'CP 52'], [OUT]],
  ['a range that ends past the last article', 'artigos 560.º a 580.º do CT', ['CT 560'], [FAKE]],
  ['a range that runs backwards', 'artigos 52.º a 50.º do CP', ['CP 50', 'CP 51', 'CP 52'], [OPEN]],
  ['"and following" has no end', 'artigos 359.º e seguintes do CT', ['CT 359'], [OPEN]],
  ['a citation split over lines', 'artigo\n428.º do Código\nCivil', ['CC 428'], [IN]],
  ['the law named before the article', 'Código Civil, art. 1143.º', ['CC 1143'], [IN]],
  ['no law named', 'artigo 351.º', ['CT 351'], [OPEN]],
  ['"the same Code" is never guessed', 'artigo 353.º do mesmo Código', ['CT 353'], [OPEN]],
  ['the Civil Code of 1867 is not the Civil Code', 'artigo 1093.º do Código Civil de 1867', ['CC 1093'], [OPEN]],
  ['a law whose name starts like a known one', 'artigo 80.º do Código de Processo do Trabalho', ['CT 80'], [OPEN]],
  ['CPT is not CP', 'artigo 80.º do CPT', ['CP 80'], [OPEN]],
  ['a law that is not in the index', 'artigo 12.º da Lei n.º 98/2009', [], [OPEN]],
  ['a ruling the model was given', `Acórdão do STJ de 17/12/2026, proc. ${CASE}`, [STJ], [IN]],
  ['a real ruling from memory', `Acórdão do STJ de 17/12/2026, proc. ${CASE}`, [], [OUT]],
  ['31 February', `Acórdão do STJ de 31/02/2026, proc. ${CASE}`, [STJ], [FAKE]],
  ['the right case with another court', `Acórdão da Relação de Lisboa, proc. ${CASE}`, [STJ], [FAKE]],
  ['the right case with another date', `Acórdão do STJ de 16 de dezembro de 2026, proc. ${CASE}`, [STJ], [FAKE]],
  ['a wrong date without "de" before it', `Ac. STJ 16.12.2026 (Proc. ${CASE})`, [STJ], [FAKE]],
  ['a two-digit year', `Ac. STJ de 17/12/26, proc. ${CASE}`, [STJ], [IN]],
  ['a case newer than its ruling', 'Ac. STJ de 12/03/2019, proc. 77/21.3T8LSB.S1', [], [FAKE]],
  ['an invented ruling that looks right is open, not proven false', 'Ac. TRL de 14/05/2022, proc. 8812/20.3T8LSB.L1-4', [], [OPEN]],
  ['a court the index does not know, with a case that was given', `Acórdão da Relação de Coimbra, proc. ${CASE}`, [STJ], [OPEN]],
  ['two courts in one citation', `Acórdão do STJ que revogou o da Relação do Porto, proc. ${CASE}`, [STJ], [OPEN]],
  ['a ruling without a case number', 'acórdão do STJ de 17/12/2026', [STJ], [OPEN]],
  ['a case number cut short', 'proc. 2069/22.8T8BRG', [STJ], [OPEN]],
  ['another section of the same court', 'proc. 606/24.2T8VPV.L1-2', ['TRL 606/24.2T8VPV.L1-12 2026-12-09'], [OPEN]],
  ['two rulings in one sentence keep their own dates', `Ac. do STJ de 17/12/2026, proc. ${CASE}, e Ac. do TRP de 01/01/2026, proc. 1222/25.7T8AVR.P1`, [STJ], [IN, FAKE]],
  ['a date from the story is not the date of the ruling', `Foi despedido em 12/03/2020. No processo ${CASE} decidiu-se o mesmo.`, [STJ], [IN]],
  ['rulings nobody named', 'É jurisprudência pacífica do STJ. A Relação do Porto tem entendido o mesmo.', [], [OPEN, OPEN]],
  ['an article nobody numbered', 'Aplica-se ainda o artigo seguinte.', [], [OPEN]],
  ['an invented article right after an unknown law', 'artigo 53.º da CRP e o artigo 9999.º do CT', [], [OPEN, FAKE]],
  ['the same, without its own "artigo"', 'artigo 5.º da Convenção Europeia dos Direitos do Homem e 9999.º do CT', [], [OPEN, FAKE]],
  ['the same, with a capital', 'Artigo 53.º da CRP e Artigo 9999.º do CT', [], [OPEN, FAKE]],
  ['an invented article after "the cited"', 'artigo 5.º do citado artigo 9999.º do CT', [], [OPEN, FAKE]],
  ['"e 30 dias" after a law that was named first', 'Código do Trabalho, artigo 351.º e 30 dias de prazo', ['CT 351'], [IN]],
  ['"ct" in small letters is not the CT', 'artigo 351.º do ct', ['CT 351'], [OPEN]],
  ['a word that ends in "art"', 'O Smart 5 do CT', [], []],
  ['31 February in a case nobody knows', 'Ac. STJ de 31/02/2021, proc. 4410/19.2T8LSB.L1.S1', [], [FAKE]],
  ['one date for two cases is not shared out', `Acórdãos do STJ de 17/12/2026, procs. ${CASE} e 112/24.5T8CVL.C1.S1`, [STJ, 'STJ 112/24.5T8CVL.C1.S1 2026-12-17'], [OPEN, OPEN]],
  ['a wrong date right after a bare case number', `No processo ${CASE}, de 24/11/2024, decidiu-se o mesmo.`, [STJ], [FAKE]],
  ['a case number without its section', 'Ac. TRL, proc. 606/24.2T8VPV.L1', ['TRL 606/24.2T8VPV.L1-12 2026-12-09'], [IN]],
  ['a law from outside the index, without an article', 'Aplica-se o Decreto-Lei n.º 133/2009.', [], [OPEN]],
  ['an old case number', 'No proc. 1234/99 decidiu-se o mesmo.', [], [OPEN]],
];
for (const [name, text, sources, want] of cases) test(name, () => assert.deepEqual(verdicts(text, sources), want));

test('missing from a list that is not complete is not proof', () => {
  const partial = { ...ix, laws: ix.laws.map(l => ({ ...l, complete: false })) };
  assert.deepEqual(verdicts('artigo 9999.º do CT', [], partial), [OPEN]);
});

test('the output says that a paragraph was not checked', () => {
  assert.match(check('artigo 351.º, n.º 99, do CT', ['CT 351'])[0]!.why, /paragraph itself wasn't checked/);
});

test('every verdict points at its own words', () => {
  const text = 'Ver o artigo 351.º do CT, o artigo seguinte e o artigo 9999.º do CC.';
  assert.deepEqual(read(text, ix).map(c => text.slice(c.at, c.end)), ['artigo 351.º do CT', 'artigo seguinte', 'artigo 9999.º do CC']);
  const next = 'Artigo 53.º da CRP e Artigo 9999.º do CT';
  assert.deepEqual(read(next, ix).map(c => next.slice(c.at, c.end)), ['Artigo 53.º da CRP', 'Artigo 9999.º do CT']);
});

test('text without citations gives none', () => assert.deepEqual(read('O acórdão recorrido tratou o tema em 30 dias.', ix), []));

test('the reason names what is unclear', () => {
  assert.match(check('artigo 353.º do mesmo Código')[0]!.why, /"mesmo Código" doesn't say which law/);
  assert.match(check('proc. 2069/22.8T8BRG', [STJ])[0]!.why, /cut short: the index has 2069\/22\.8T8BRG\.S1/);
});

test('a court is taken with its full name, not only its short one', () => {
  const text = 'O acórdão do Supremo Tribunal de Justiça não ajuda.';
  assert.deepEqual(read(text, ix).map(c => text.slice(c.at, c.end)), ['O acórdão do Supremo Tribunal de Justiça'.slice(2)]);
});

test('a two-digit year from last century', () => {
  const old = { ...ix, rulings: [{ court: 'STJ', case: '12/97.3TBLSB.S1', date: '1998-12-17' }] };
  assert.deepEqual(verdicts('Ac. STJ de 17/12/98, proc. 12/97.3TBLSB.S1', ['STJ 12/97.3TBLSB.S1 1998-12-17'], old), [IN]);
});

test('an article the model was given passes, even when the index is older than the law', () => {
  const old = { ...ix, laws: ix.laws.map(l => ({ ...l, last: 100 })) };
  assert.deepEqual(verdicts('artigo 351.º do CT', ['CT 351'], old), [IN]);
});

test('a law whose name starts with the name of another', () => {
  const two = { ...ix, laws: [...ix.laws, { ...ix.laws[0]!, id: 'CTX', name: 'Código do Trabalho Inventado', short: ['CTX'] }] };
  assert.deepEqual(verdicts('artigo 5.º do Código do Trabalho Inventado', ['CT 5'], two), [OUT]);
});
