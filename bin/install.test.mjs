// Runs the real installer with stub agents, throwaway homes and a fake MCP server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const INSTALLER = fileURLToPath(new URL('./install.mjs', import.meta.url));
const windows = process.platform === 'win32';

async function setup(t, { good = [] } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'sia-install-'));
  const seen = [];
  const server = http.createServer((req, res) => {
    const token = req.headers.authorization?.slice(7);
    if (token) seen.push(token);
    if (good.includes(token)) return res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
    res.writeHead(401, { 'www-authenticate': 'Bearer resource_metadata="http://x"' }).end('{}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.close(); server.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); });

  const bin = path.join(dir, 'bin');
  for (const d of ['bin', 'claude', 'codex', 'home']) mkdirSync(path.join(dir, d));
  const stub = (name, code) => {
    const file = path.join(bin, windows ? `${name}.cmd` : name);
    writeFileSync(file, windows ? `@echo Connected, Needs authentication\r\n@exit /b ${code}\r\n` : `#!/bin/sh\necho "Connected, Needs authentication"\nexit ${code}\n`);
    chmodSync(file, 0o755);
  };
  // OpenCode counts as not installed: its setup writes the real user environment on Windows.
  stub('claude', 0); stub('codex', 0); stub('opencode', 1);

  const url = `http://127.0.0.1:${server.address().port}/mcp`;
  const settings = path.join(dir, 'claude', 'settings.json');
  const toml = path.join(dir, 'codex', 'config.toml');
  const run = (args = [], extra = {}, input = '') => new Promise((resolve) => {
    const env = { ...process.env, CLAUDE_CONFIG_DIR: path.dirname(settings), CODEX_HOME: path.dirname(toml), XDG_CONFIG_HOME: path.join(dir, 'home'), HOME: path.join(dir, 'home'), USERPROFILE: path.join(dir, 'home') };
    for (const k of Object.keys(env)) if (/^(path|sia_mcp_.*)$/i.test(k)) delete env[k];
    env.PATH = [bin, ...(windows ? [path.join(process.env.SystemRoot, 'System32')] : ['/usr/bin', '/bin'])].join(path.delimiter);
    const child = spawn(process.execPath, [INSTALLER, '--url', url, ...args], { env: { ...env, ...extra } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('close', (code) => resolve({ code, out }));
    child.stdin.end(input);
  });
  const text = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
  return { url, seen, run, settings, toml, save: (token) => writeFileSync(settings, JSON.stringify({ env: { SIA_MCP_TOKEN: token, SIA_MCP_URL: url, KEEP: '1' } })), text };
}

test('T-F234-19 a saved token that the server rejects is dropped, and the install goes on to the browser sign-in', async (t) => {
  const s = await setup(t);
  s.save('sia_dead');
  writeFileSync(s.toml, `model = "x"\n\n[mcp_servers.shipitanyway]\nurl = "${s.url}"\nhttp_headers = { Authorization = "Bearer sia_dead" }\n`);
  const r = await s.run();
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /no longer works/);
  assert.match(r.out, /connect in the browser/);
  assert.deepEqual(JSON.parse(s.text(s.settings)).env, { KEEP: '1', SIA_MCP_URL: s.url });
  assert.ok(!s.text(s.toml).includes('sia_dead'));
  assert.match(s.text(s.toml), /model = "x"/);
});

test('T-F234-19 a working token in a later place is kept when an earlier one is dead', async (t) => {
  const s = await setup(t, { good: ['sia_good'] });
  s.save('sia_good');
  const r = await s.run([], { SIA_MCP_TOKEN: 'sia_dead', SIA_MCP_URL: s.url });
  assert.equal(r.code, 0, r.out);
  assert.equal(JSON.parse(s.text(s.settings)).env.SIA_MCP_TOKEN, 'sia_good');
  assert.match(s.text(s.toml), /Bearer sia_good/);
});

test('T-F234-19 a rejected token that the person typed stops the install', async (t) => {
  const s = await setup(t);
  const r = await s.run(['--token-stdin'], {}, 'sia_typo');
  assert.equal(r.code, 1);
  assert.match(r.out, /rejected the token/);
  assert.equal(s.text(s.settings), '');
});

test('T-F234-19 a token in the shell for another server: never sent, and the person is warned', async (t) => {
  const s = await setup(t);
  const r = await s.run([], { SIA_MCP_TOKEN: 'sia_elsewhere' });
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(s.seen, []);
  assert.match(r.out, /SIA_MCP_TOKEN is still set/);
  assert.doesNotMatch((await s.run()).out, /still set/);
});

test('T-F234-19 a token in the environment: Codex reads it without blocking a later browser sign-in', async (t) => {
  const s = await setup(t, { good: ['sia_good'] });
  const r = await s.run([], { SIA_MCP_TOKEN: 'sia_good', SIA_MCP_URL: s.url });
  assert.equal(r.code, 0, r.out);
  assert.match(s.text(s.toml), /^env_http_headers = \{ "X-SIA-Token" = "SIA_MCP_TOKEN" \}$/m);
  assert.ok(!s.text(s.toml).includes('sia_good') && !s.text(s.toml).includes('bearer_token_env_var'));
  assert.doesNotMatch(r.out, /still set/);
});
