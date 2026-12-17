// #89: the GitHub run trigger, ciContext and the preview/check errors must stay documented. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const toolRef = read('skills/sia-mcp-website-testing/references/tool-reference.md');
const errors = read('skills/sia-mcp-run-debugging/references/error-catalog.md');

test('list_runs names the GITHUB trigger and get_run names ciContext', () => {
  assert.match(toolRef, /`trigger`: MANUAL, SCHEDULE, CI, MCP, IDENTITY, ASSIST or GITHUB/);
  assert.match(toolRef, /`ciContext` `\{actor, event, workflow, branch, repoId\}`/);
});
test('the error catalog explains egress_blocked and mapping_removed', () => {
  assert.match(errors, /`egress_blocked: the page tried to reach/);
  assert.match(errors, /`mapping_removed`/);
});
