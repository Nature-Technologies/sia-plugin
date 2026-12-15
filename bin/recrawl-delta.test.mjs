// #117 / #177: the delta-mode and re-crawl rules must stay in the skills: the three tools are documented, delta mode
// never deletes checks, and INV counts only the screens the crawl itself reached. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const toolRef = read('skills/sia-mcp-website-testing/references/tool-reference.md');
const qa = read('skills/sia-full-product-qa/SKILL.md');
const brief = read('skills/sia-full-product-qa/references/model-agent-brief.md');
const report = read('skills/sia-full-product-qa/references/coverage-report.md');

test('the re-crawl tools each have a tool-reference row with their scope', () => {
  for (const [tool, scope] of [['recrawl_app', 'checks:edit'], ['get_inventory_diff', 'checks:read'], ['list_crawls', 'checks:read']]) {
    const row = toolRef.split('\n').find((l) => l.startsWith(`| \`${tool}\` |`));
    assert.ok(row, `${tool}: no row`);
    assert.ok(row.includes(`\`${scope}\``), `${tool}: scope ${scope} missing`);
  }
});

test('delta mode re-crawls, plans only what changed, and never deletes checks', () => {
  const delta = /\*\*Delta mode \(ShipItAnyway #117\)\.\*\*([\s\S]*?)\n\*\*Phase 1a: crawl\.\*\*/.exec(qa);
  assert.ok(delta, 'no Delta mode section before phase 1a');
  const text = delta[1];
  for (const needle of ['recrawl_app', 'get_inventory_diff', '.sia/delta.md', 'untested', 'affectedChecks', 'Never delete or rewrite a check']) {
    assert.ok(text.includes(needle), `delta mode: "${needle}" missing`);
  }
  assert.ok(report.includes('## `.sia/delta.md`'), 'coverage-report: no .sia/delta.md format');
  assert.match(brief, /Delta mode \(ShipItAnyway #117\)/);
  assert.match(brief, /removed in <crawlId>/);
});

test('#177: INV counts get_crawl screens; earlier-crawl screens are confirmed, not counted', () => {
  assert.match(brief, /inventory screens of a role are `get_crawl\(crawlId\)\.screens`/);
  assert.match(brief, /seen in an earlier crawl, confirm/);
  assert.match(brief, /`INV`: for each crawled role, how many of that role's inventory screens \(`get_crawl\(crawlId\)\.screens`\)/);
});

test('#177: previous allowPosts are read with list_crawls and restored only after the user answers', () => {
  assert.match(qa, /\*\*Earlier crawls \(#177\)\.\*\*/);
  assert.match(qa, /previous allowPosts: <n> endpoints/);
  assert.match(qa, /Never pass them yourself before the user answers/);
  assert.match(qa, /each `previous allowPosts` Note \(whether to restore/);
});
