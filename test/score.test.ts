import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadIndex } from '../src/files.ts';
import { falseAlarms, loadCases, misses, score, wronglyAccused, type Case } from '../src/score.ts';

const ix = loadIndex('examples/index.json'), file = join(mkdtempSync(join(tmpdir(), 'citations-')), 'c.json');
const one = (text: string, cites: unknown[], sources: string[] = []) => ({ id: 'a', text, sources, cites }) as Case;
const load = (...c: Case[]) => { writeFileSync(file, JSON.stringify(c)); return loadCases(file); };

// Neither set is blind any more, so this guards against going backwards. It isn't evidence of quality.
for (const [set, answers, cites] of [['cases', 30, 53], ['held-out', 10, 26]] as const) test(`the ${set} set stays without mistakes`, () => {
  const s = score(loadCases(`examples/${set}.json`), ix);
  assert.deepEqual([s.answers, s.rows.length, misses(s), falseAlarms(s), wronglyAccused(s), s.extra], [answers, cites, [], [], [], []]);
});

test('each kind of mistake is counted as its own kind', () => {
  // The labels are wrong on purpose.
  const s = score([one('artigo 351.º do CT, artigo 353.º do CT e artigo 9999.º do CT', [['artigo 351.º do CT', 'invented'], ['artigo 353.º do CT', 'given'], ['artigo 9999.º do CT', 'real']], ['CT 351'])], ix);
  assert.deepEqual([misses(s), falseAlarms(s), wronglyAccused(s)].map(l => l.map(r => r.quote)), [['artigo 351.º do CT'], ['artigo 353.º do CT'], ['artigo 9999.º do CT']]);
});

test('a labelled citation nobody noticed is a miss', () => {
  assert.equal(misses(score([one('Como se sabe, é assim.', [['Como se sabe', 'unclear']])], ix)).length, 1);
});

test('one citation can not answer for two labels, and one without a label is listed', () => {
  const s = score([one('artigo 351.º do CT', [['artigo 351.º', 'given'], ['CT', 'given']], ['CT 351'])], ix);
  assert.deepEqual(s.rows.map(r => r.verdict), ['in the sources', 'not found']);
  assert.equal(score([one('artigo 351.º do CT', [])], ix).extra.length, 1);
});

test('a broken set is refused: an id twice, words that are not in the text, an unknown label', () => {
  const ok = one('artigo 351.º do CT', [['CT', 'given']]);
  assert.throws(() => load(ok, ok), /needs its own id/);
  assert.throws(() => load(one('artigo 351.º do CT', [['CC', 'given']])), /isn't in the text/);
  assert.throws(() => load(one('artigo 351.º do CT', [['CT', 'fine']])), /isn't a label/);
});

test('score exits with 2 when there is any mistake', () => {
  load(one('artigo 353.º do CT', [['artigo 353.º do CT', 'given']]));
  const run = (f: string) => spawnSync(process.execPath, ['src/cli.ts', 'score', f, '--index', 'examples/index.json']).status;
  assert.deepEqual([run(file), run('examples/cases.json')], [2, 0]);
});
