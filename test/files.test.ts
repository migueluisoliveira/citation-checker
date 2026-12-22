import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadIndex, parseSources } from '../src/files.ts';

const dir = mkdtempSync(join(tmpdir(), 'citations-'));
const write = (name: string, x: unknown) => { const p = join(dir, name); writeFileSync(p, typeof x === 'string' ? x : JSON.stringify(x)); return p; };
const good = () => JSON.parse(readFileSync('examples/index.json', 'utf8'));
const refused = (change: (j: any) => void, why: RegExp) => { const j = good(); change(j); assert.throws(() => loadIndex(write('i.json', j)), why); };
const cli = (...a: string[]) => spawnSync(process.execPath, ['src/cli.ts', ...a, '--index', 'examples/index.json'], { encoding: 'utf8' });

test('the index must say whether a law is complete', () => refused(j => { delete j.laws[0].complete; }, /complete must be true or false/));
test('one name for two laws is refused', () => refused(j => { j.laws[1].short.push('CT'); }, /"CT" is a name of two entries/));
test('a ruling dated 31 February is refused', () => refused(j => { j.rulings[0].date = '2026-02-31'; }, /a real date/));
test('a ruling from an unlisted court is refused', () => refused(j => { j.rulings[0].court = 'TRC'; }, /needs a listed court/));

test('an id used twice is refused', () => refused(j => { j.courts[1].id = 'STJ'; }, /STJ is listed twice/));
test('a ruling without a real case number is refused', () => refused(j => { j.rulings[0].case = 'abc'; }, /needs a listed court, a case number/));
test('a law without articles is refused', () => refused(j => { j.laws[0].last = 0; }, /needs last/));
test('an index checked on 31 February is refused', () => refused(j => { j.asOf = '2026-02-31'; }, /needs asOf/));

test('a source that names no known law is refused, not skipped', () => {
  const ix = loadIndex('examples/index.json');
  assert.throws(() => parseSources(['CRP 53'], ix, 's'), /"CRP" isn't a law or court/);
  assert.throws(() => parseSources(['CT 351 353'], ix, 's'), /one article/);
  assert.throws(() => parseSources(['STJ 2069/22.8T8BRG.S1'], ix, 's'), /a court, a case number and a date/);
  assert.throws(() => parseSources(['STJ abc 2026-12-17'], ix, 's'), /a court, a case number and a date/);
  assert.throws(() => parseSources('CT 351', ix, 's'), /must be a list/);
});

test('exit code 0 only when every citation was in the sources', () => {
  const s = write('s.json', ['CT 351']), run = (t: string) => cli('check', write('a.txt', t), '--sources', s);
  assert.equal(run('artigo 351.º do CT').status, 0);
  assert.equal(run('artigo 351.º do CT e artigo 353.º do CT').status, 2);
  assert.equal(run('Artigo 351.º.').status, 2);
});

test('an answer whose accents are stored as separate characters reads the same', () => {
  assert.equal(cli('check', write('a.txt', 'artigo 351.º do Código do Trabalho'.normalize('NFD')), '--sources', write('s.json', ['CT 351'])).status, 0);
});

test('an answer without citations is not a pass', () => {
  const r = cli('check', write('a.txt', 'Depende do caso.'), '--sources', write('s.json', []));
  assert.equal(r.status, 2);
  assert.match(r.stdout, /No citations found/);
});

test('wrong use and broken files exit with 1', () => {
  assert.equal(cli('check', 'nowhere.txt').status, 1);
  assert.equal(cli('check', write('a.txt', 'x'), '--sources', write('s.json', '{')).status, 1);
});
