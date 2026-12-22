import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadIndex } from '../src/files.ts';

const OFFICIAL = ['www.pgdlisboa.pt', 'www.dgsi.pt'];
const HOSTS = [...OFFICIAL, 'github.com', '127.0.0.1'];

// This checks what is allowed, not what is forbidden: a public list of names to hide would give them away (ADR 006).
function strangers(text: string): string[] {
  const out: string[] = [];
  for (const [whole, host] of [...text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi), ...text.matchAll(/[\w.+-]+@([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/gi)]) if (!HOSTS.includes(host!.toLowerCase())) out.push(whole);
  for (const [phone] of text.matchAll(/(?<![\w.])(?:\+|00)\d[\d ()-]{7,}\d/g)) out.push(phone);
  for (const [handle] of text.matchAll(/(?<![\w/`.])@[a-z][\w-]{2,}(?!\/)\b/gi)) out.push(handle);
  return out;
}

test('the check itself notices a real-looking link, email, phone and handle', () => {
  for (const f of ['https:' + '//escritorio.pt/x', 'ana@escritorio.' + 'pt', '+351 912 ' + '345 678', '@' + 'anasilva']) assert.equal(strangers(`ver ${f} aqui`).length, 1, f);
  assert.deepEqual(strangers('http://www.dgsi.pt/x, https://www.pgdlisboa.pt/leis'), []);
});

test('no file in this repo links to anything but official legal sites and GitHub, or has an email, phone or handle', () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).trim().split('\n').filter(f => f !== 'package-lock.json' && f !== 'package.json' && !f.startsWith('.github/'));
  assert.ok(files.length > 20);
  for (const f of files) assert.deepEqual(strangers(readFileSync(f, 'utf8')), [], f);
});

test('every law and court in the index comes from an official site', () => {
  const ix = loadIndex('examples/index.json');
  for (const x of [...ix.laws, ...ix.courts]) assert.ok(OFFICIAL.includes(new URL(x.source).hostname), x.id);
});

test('every command in the README prints what the README says', () => {
  let checked = 0;
  for (const [, block] of readFileSync('README.md', 'utf8').matchAll(/```\n(\$ (?:citation-checker|node compare)[\s\S]*?)\n```/g)) {
    const [command, ...shown] = block!.split('\n');
    const args = command!.replace('$ citation-checker', 'src/cli.ts').replace('$ node ', '').split(' ');
    const out = spawnSync(process.execPath, args, { encoding: 'utf8' });
    assert.equal(out.stderr, '');
    assert.equal(out.stdout.trimEnd(), shown.join('\n').trimEnd(), command);
    checked++;
  }
  assert.equal(checked, 2);
});

test('the saved comparison is the one its scores give', () => {
  const out = spawnSync(process.execPath, ['compare/similarity.ts'], { encoding: 'utf8' });
  assert.equal(out.stdout, readFileSync('results/similarity.txt', 'utf8'));
});
