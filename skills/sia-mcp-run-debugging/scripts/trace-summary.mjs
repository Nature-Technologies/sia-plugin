#!/usr/bin/env node
// Summarise an unzipped Playwright trace from a ShipItAnyway run.
// Usage: node trace-summary.mjs <unzipped trace dir> [--all]
//   default: failed requests, console errors, failed calls, 10 slowest calls
//   --all:   also failed static assets and every non-static request
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const showAll = process.argv.includes('--all');
if (!dir) {
  console.error('usage: node trace-summary.mjs <unzipped trace dir> [--all]');
  process.exit(1);
}

const lines = (file) =>
  readFileSync(path.join(dir, file), 'utf8').split('\n').filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
const files = readdirSync(dir);
const network = files.filter((f) => f.endsWith('.network')).flatMap(lines);
const events = files.filter((f) => f.endsWith('.trace')).flatMap(lines);

const STATIC = /\.(js|mjs|css|png|jpe?g|gif|svg|ico|woff2?|ttf|map)(\?|$)/i;
const requests = network
  .filter((e) => e.type === 'resource-snapshot')
  .map(({ snapshot: s }) => ({
    at: s.startedDateTime, ms: Math.round(s.time), method: s.request.method, status: s.response.status, url: s.request.url,
  }));
const fmt = (r) => `${r.at}  ${r.method} ${r.status}  ${r.ms}ms  ${r.url}`;

// Failed assets are usually noise (or a broken deploy); failed API calls are usually the finding.
const failed = requests.filter((r) => r.status >= 400 || r.status <= 0);
const failedApi = failed.filter((r) => !STATIC.test(r.url));
console.log(`== Failed requests (${failedApi.length}, plus ${failed.length - failedApi.length} static assets${showAll ? '' : ' hidden; --all lists them'})`);
(showAll ? failed : failedApi).forEach((r) => console.log(fmt(r)));

if (showAll) {
  const api = requests.filter((r) => !STATIC.test(r.url));
  console.log(`\n== Non-static requests (${api.length})`);
  api.forEach((r) => console.log(fmt(r)));
}

// Asset load failures repeat the network section: count them instead of listing them.
const consoleErrors = events.filter((e) => e.type === 'console' && e.messageType === 'error');
const assetNoise = (e) => e.text.startsWith('Failed to load resource') && STATIC.test(e.location?.url ?? '');
const distinct = new Map();
for (const e of consoleErrors.filter((e) => showAll || !assetNoise(e))) {
  const key = `${e.text}${e.location?.url ? `  @ ${e.location.url}` : ''}`;
  distinct.set(key, (distinct.get(key) ?? 0) + 1);
}
const hidden = showAll ? 0 : consoleErrors.filter(assetNoise).length;
console.log(`\n== Console errors (${distinct.size} distinct${hidden ? `, plus ${hidden} asset-load errors hidden` : ''})`);
distinct.forEach((count, text) => console.log(`${count > 1 ? `${count}x ` : ''}${text}`));

const before = new Map(events.filter((e) => e.type === 'before').map((e) => [e.callId, e]));
const calls = events.filter((e) => e.type === 'after').flatMap((a) => {
  const b = before.get(a.callId);
  if (!b) return [];
  return [{ method: `${b.class}.${b.method}`, selector: b.params?.selector ?? b.params?.url ?? '', ms: Math.round(a.endTime - b.startTime), error: a.error?.message }];
});
// The runner probes candidate selectors with short waitForSelector calls; their failures are expected.
const probe = (c) => c.method.endsWith('.waitForSelector') && c.ms <= 1000;
const errored = calls.filter((c) => c.error);
const shown = errored.filter((c) => showAll || !probe(c));
const probes = errored.length - shown.length;
console.log(`\n== Failed Playwright calls (${shown.length}${probes ? `, plus ${probes} selector probes hidden; --all lists them` : ''})`);
shown.forEach((c) => console.log(`${c.method} ${c.selector}\n   ${c.error.split('\n')[0]}`));

console.log('\n== Slowest Playwright calls');
[...calls].sort((x, y) => y.ms - x.ms).slice(0, 10).forEach((c) => console.log(`${String(c.ms).padStart(7)}ms  ${c.method} ${c.selector}`));
