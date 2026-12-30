// Run: node --test bin/
// The installer's tool probe (PR #2 review): which plugin tools a token unlocks, read correctly from JSON or SSE replies
// across pages, the session always closed, and a warning only when tools the plugin needs are missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CORE_TOOLS, describeTools, probeAuth, probeTools, savedTokens } from './probe.mjs';

const ALL = [...CORE_TOOLS, 'list_projects', 'list_organizations', 'list_products', 'get_product', 'create_flow'];

// A fake MCP server: tools/list answers in pages of `pageSize`, as JSON or as SSE (optionally after a notification).
function fakeServer(names, { pageSize = 100, sse = false, noiseFirst = false } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method: init.method, rpc: body?.method, session: init.headers['mcp-session-id'] });
    if (init.method === 'DELETE' || !body?.id) return new Response(null, { status: 202 });
    const start = Number(body.params?.cursor ?? 0);
    const page = names.slice(start, start + pageSize).map((name) => ({ name }));
    const next = start + pageSize < names.length ? String(start + pageSize) : undefined;
    const reply = { jsonrpc: '2.0', id: body.id, result: { tools: page, ...(next ? { nextCursor: next } : {}) } };
    if (!sse) return new Response(JSON.stringify(reply), { headers: { 'content-type': 'application/json' } });
    const noise = noiseFirst ? `event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/message', params: {} })}\n\n` : '';
    return new Response(`${noise}event: message\ndata: ${JSON.stringify(reply)}\n\n`, { headers: { 'content-type': 'text/event-stream' } });
  };
  return { fetchImpl, calls };
}

test('counts every tool across pages and finds the core tools; the session is closed with DELETE', async () => {
  const { fetchImpl, calls } = fakeServer(ALL, { pageSize: 4 });
  const r = await probeTools({ url: 'http://m/mcp', token: 't', sessionId: 's1', fetchImpl });
  assert.deepEqual(r, { count: ALL.length, missing: [] });
  assert.equal(calls.filter((c) => c.rpc === 'tools/list').length, Math.ceil(ALL.length / 4), 'followed nextCursor');
  assert.deepEqual(calls.at(-1), { method: 'DELETE', rpc: undefined, session: 's1' });
});

test('an SSE reply is read from the data line of the response, not a notification sent before it', async () => {
  const { fetchImpl } = fakeServer(ALL, { sse: true, noiseFirst: true });
  assert.deepEqual(await probeTools({ url: 'u', token: 't', sessionId: 's', fetchImpl }), { count: ALL.length, missing: [] });
});

test('a narrow token (discovery tools only, or checks:read only) is reported with the core tools it is missing', async () => {
  const { fetchImpl } = fakeServer(['list_projects', 'list_organizations', 'list_products', 'get_product', 'list_tests', 'get_test']);
  const r = await probeTools({ url: 'u', token: 't', sessionId: 's', fetchImpl });
  assert.equal(r.count, 6);
  assert.deepEqual(r.missing, CORE_TOOLS.filter((n) => !['list_tests', 'get_test'].includes(n)));
  const d = describeTools(r);
  assert.equal(d.level, 'warn');
  assert.match(d.text, /SIA plugin \(MCP\)/);
  assert.match(d.text, /save_test/);
});

test('a full token gets one plain line and no hint', () => {
  assert.deepEqual(describeTools({ count: 65, missing: [] }), { level: 'ok', text: '✔ The token unlocks 65 tools.' });
});

test('any failure (no session, bad reply, network) gives no result and still closes the session', async () => {
  assert.equal(await probeTools({ url: 'u', token: 't', sessionId: null, fetchImpl: async () => { throw new Error('x'); } }), null);
  const calls = [];
  const broken = async (_u, init) => { calls.push(init.method); if (init.method === 'DELETE') return new Response(null); return new Response('not json'); };
  assert.equal(await probeTools({ url: 'u', token: 't', sessionId: 's', fetchImpl: broken }), null);
  assert.equal(calls.at(-1), 'DELETE');
  assert.equal(describeTools(null), null);
});

// #234: may people connect to this server in the browser?
test('T-F234-19 probeAuth tells a server with browser sign-in from one that only takes a token', async () => {
  const answer = (status, headers = {}) => async () => new Response('{}', { status, headers });
  assert.equal(await probeAuth({ url: 'u', fetchImpl: answer(401, { 'www-authenticate': 'Bearer resource_metadata="https://x/.well-known/oauth-protected-resource"' }) }), 'browser');
  assert.equal(await probeAuth({ url: 'u', fetchImpl: answer(401) }), 'token-only');
  assert.equal(await probeAuth({ url: 'u', fetchImpl: answer(502) }), null);
  assert.equal(await probeAuth({ url: 'u', fetchImpl: async () => { throw new Error('x'); } }), null);
});

test('T-F234-19 savedTokens finds earlier tokens wherever it is kept, and only for the same server', () => {
  const url = 'https://a/mcp', defaultUrl = 'https://a/mcp';
  const none = { env: {}, claudeEnv: {}, codexToml: '', siaEnv: '', url, defaultUrl };
  assert.deepEqual(savedTokens(none), []);
  assert.deepEqual(savedTokens({ ...none, env: { SIA_MCP_TOKEN: 'sia_e' } }), [{ token: 'sia_e', from: 'environment' }]);
  assert.deepEqual(savedTokens({ ...none, claudeEnv: { SIA_MCP_TOKEN: 'sia_c' } }), [{ token: 'sia_c', from: 'file' }]);
  const toml = '[a]\nx = 1\n\n[mcp_servers.shipitanyway]\nurl = "https://a/mcp"\nhttp_headers = { Authorization = "Bearer sia_x" }\n\n[b]\nurl = "https://z"\n';
  assert.deepEqual(savedTokens({ ...none, codexToml: toml }), [{ token: 'sia_x', from: 'file' }]);
  assert.deepEqual(savedTokens({ ...none, codexToml: toml.replaceAll('\n', '\r\n') }), [{ token: 'sia_x', from: 'file' }]);
  assert.deepEqual(savedTokens({ ...none, siaEnv: "export SIA_MCP_TOKEN='sia_s'\n" }), [{ token: 'sia_s', from: 'file' }]);
  // A token saved for one server is never offered to another.
  const all = { env: { SIA_MCP_TOKEN: 'sia_e' }, claudeEnv: { SIA_MCP_TOKEN: 'sia_c' }, codexToml: toml, siaEnv: "export SIA_MCP_TOKEN='sia_s'\n", url: 'https://other/mcp', defaultUrl };
  assert.deepEqual(savedTokens(all), []);
  assert.deepEqual(savedTokens({ ...all, claudeEnv: { SIA_MCP_TOKEN: 'sia_c', SIA_MCP_URL: 'https://other/mcp' } }), [{ token: 'sia_c', from: 'file' }]);
  // Every place counts, once each: the first may hold a dead token.
  assert.deepEqual(savedTokens({ ...none, env: { SIA_MCP_TOKEN: 'sia_e' }, claudeEnv: { SIA_MCP_TOKEN: 'sia_e' }, siaEnv: "export SIA_MCP_TOKEN='sia_s'\n" }), [{ token: 'sia_e', from: 'environment' }, { token: 'sia_s', from: 'file' }]);
  // Checked before it is sent anywhere.
  assert.deepEqual(savedTokens({ ...none, claudeEnv: { SIA_MCP_TOKEN: 'sia_x"; rm' }, env: { SIA_MCP_TOKEN: 'other' } }), []);
});

test('T-F234-19 the plugin configs never send an empty key as Authorization', async () => {
  const read = async (f) => JSON.parse(await readFile(new URL(f, import.meta.url), 'utf8')).mcpServers.shipitanyway;
  const claude = await read('../.mcp.json');
  assert.deepEqual(claude.headers, { 'X-SIA-Token': '${SIA_MCP_TOKEN:-}' });
  assert.equal(claude.oauth.clientId, 'sia-plugin-claude-code');
  const codex = await read('../codex/mcp.json');
  // With bearer_token_env_var, Codex ignores a browser sign-in, even while the variable is unset.
  assert.equal(codex.bearer_token_env_var, undefined);
  assert.deepEqual(codex.env_http_headers, { 'X-SIA-Token': 'SIA_MCP_TOKEN' });
  assert.equal(codex.oauth.clientId, 'sia-plugin-codex');
});
