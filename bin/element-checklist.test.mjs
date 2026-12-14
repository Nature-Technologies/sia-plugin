// #112: the element test-design checklist must map every inventory kind (ShipItAnyway crawler ElementKind) to a
// checklist, and every checklist must have at least one positive and one negative case. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const FILE = new URL('../skills/sia-system-model/references/element-checklist.md', import.meta.url);
// A copy of the crawler's ElementKind (ShipItAnyway backend/src/services/crawler/types.ts): update both together.
const KINDS = ['button', 'link', 'input', 'textarea', 'select', 'checkbox', 'radio', 'switch', 'tab', 'menuitem', 'option', 'combobox', 'slider', 'file', 'other'];

const cells = (line) => line.split('|').slice(1, -1).map((c) => c.trim());

/** Problems with a checklist document; empty when it is complete. */
export function checkChecklist(md) {
  const problems = [];
  const mapping = /## 1\. Which checklist\n([\s\S]*?)\n## /.exec(md);
  if (!mapping) return ['no "## 1. Which checklist" section'];
  const rows = mapping[1].split('\n').filter((l) => l.startsWith('| `')).map(cells);
  const mapped = new Set(rows.flatMap((r) => [...r[0].matchAll(/`([a-z]+)`/g)].map((m) => m[1])));
  for (const k of KINDS) if (!mapped.has(k)) problems.push(`kind ${k}: not mapped to a checklist`);

  const sections = new Map();
  for (const part of md.split('\n### ').slice(1)) {
    const [title, ...body] = part.split('\n');
    const kinds = body.filter((l) => l.startsWith('|') && !l.startsWith('|---')).map((l) => cells(l)[1]);
    sections.set(title.trim(), kinds);
  }
  for (const r of rows) {
    const target = r[2].replace(/\s*\(.*$/, '');
    if (!sections.has(target)) problems.push(`checklist ${target}: mapped but has no "### ${target}" section`);
  }
  for (const [title, kinds] of sections) {
    if (!kinds.includes('positive')) problems.push(`${title}: no positive case`);
    if (!kinds.includes('negative')) problems.push(`${title}: no negative case`);
  }
  // Every case states when it may be n/a ("never" when it may not), so an n/a always has a reason to quote.
  for (const part of md.split('\n### ').slice(1)) {
    const [title, ...body] = part.split('\n');
    for (const l of body.filter((x) => x.startsWith('|') && !x.startsWith('|---') && !x.startsWith('| Case'))) {
      const c = cells(l);
      if (!c[4]) problems.push(`${title.trim()} ${c[0]}: no "n/a when"`);
    }
  }
  return problems;
}

const real = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');

test('the checklist maps every inventory kind and every checklist has positive and negative cases', () => {
  assert.deepEqual(checkChecklist(real), []);
});

test('an unmapped kind is reported (negative)', () => {
  const md = real.replace(/^\| `file` \|.*\n/m, '');
  assert.notEqual(md, real);
  assert.ok(checkChecklist(md).includes('kind file: not mapped to a checklist'));
});

test('a checklist without a negative case is reported (negative)', () => {
  const [before, after] = real.split('\n### upload\n');
  const end = after.indexOf('\n### ');
  const upload = after.slice(0, end).replace(/\| negative \|/g, '| positive |');
  const md = `${before}\n### upload\n${upload}${after.slice(end)}`;
  assert.ok(checkChecklist(md).includes('upload: no negative case'));
});

test('a mapped checklist with no section is reported (negative)', () => {
  const md = real.replace('\n### tab\n', '\n### tabs\n');
  assert.ok(checkChecklist(md).includes('checklist tab: mapped but has no "### tab" section'));
});

test('a case without an "n/a when" reason is reported (negative)', () => {
  const md = real.replace('| empty-file | negative | boundary | data case: a 0-byte file | never |', '| empty-file | negative | boundary | data case: a 0-byte file |  |');
  assert.notEqual(md, real);
  assert.ok(checkChecklist(md).includes('upload empty-file: no "n/a when"'));
});

test('a link or toggle that writes data maps to side-effect action, before its kind\'s own checklist', () => {
  const block = /## 1\. Which checklist\n([\s\S]*?)\n## /.exec(real)[1].split('\n').filter((l) => l.startsWith('| `'));
  const first = cells(block[0]);
  assert.match(first[0], /`link`/);
  assert.match(first[0], /`switch`/);
  assert.match(first[1], /write/);
  assert.equal(first[2], 'side-effect action');
});
