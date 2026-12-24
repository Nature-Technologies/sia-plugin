// Every SKILL.md must load whole in every harness, and every reference it names must exist. Run: npm test
// Antigravity loads only the first 24,000 bytes of a SKILL.md body; Claude Code and the Agent Skills spec ask for
// under 500 lines and a description of at most 1024 characters. The limits below keep a margin under both.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const MAX_BODY_BYTES = 20000;
const MAX_LINES = 450;
const root = new URL('../skills/', import.meta.url);

for (const name of readdirSync(root)) {
  const dir = new URL(`${name}/`, root);
  const text = readFileSync(new URL('SKILL.md', dir), 'utf8').replace(/\r\n/g, '\n');
  const [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];

  test(`${name}: SKILL.md fits every harness`, () => {
    assert.ok(body, 'no frontmatter');
    assert.match(front, new RegExp(`^name: ${name}$`, 'm'));
    const description = /^description: (.*)$/m.exec(front)?.[1] ?? '';
    assert.ok(description.length > 0 && description.length <= 1024, `description is ${description.length} chars`);
    const bytes = Buffer.byteLength(body);
    assert.ok(bytes <= MAX_BODY_BYTES, `body is ${bytes} bytes (max ${MAX_BODY_BYTES}): move detail to references/`);
    const lines = text.split('\n').length;
    assert.ok(lines <= MAX_LINES, `${lines} lines (max ${MAX_LINES})`);
  });

  test(`${name}: every reference file is named in SKILL.md, and every named one exists`, () => {
    const named = new Set([...body.matchAll(/`references\/([\w.-]+\.md)`/g)].map((m) => m[1]));
    for (const file of named) assert.ok(existsSync(new URL(`references/${file}`, dir)), `references/${file} is missing`);
    const onDisk = existsSync(new URL('references/', dir)) ? readdirSync(new URL('references/', dir)) : [];
    for (const file of onDisk) assert.ok(named.has(file), `references/${file} is never named in SKILL.md, so it never loads`);
  });
}

test('the split-out detail is required reading, not optional', () => {
  const qa = readFileSync(new URL('sia-full-product-qa/SKILL.md', root), 'utf8');
  for (const file of ['phases-triage-to-checkpoint.md', 'phases-build-to-report.md']) {
    assert.match(qa, new RegExp(`First read \`references/${file.replace('.', '\\.')}\``), `${file}: no "First read" in the phase list`);
  }
  assert.match(qa, /Read the file before you start its first phase, and read\nit whole/);
  const web = readFileSync(new URL('sia-mcp-website-testing/SKILL.md', root), 'utf8');
  assert.match(web, /read\s`references\/screen-sizes-and-ui-tests\.md` whole/);
});
