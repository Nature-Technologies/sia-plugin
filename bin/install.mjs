#!/usr/bin/env node
// Installs the sia plugin into Claude Code, Codex and OpenCode. People then connect in the browser, so nothing is stored.
// With a token (--token, --token-stdin, or one that is already set) it stores the token where each agent reads it.
// Safe to run again.
//   npx github:Nature-Technologies/sia-plugin [--url https://<host>/mcp] [--token | --token-stdin]
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { CODEX_TABLE, describeTools, probeAuth, probeTools, savedTokens, TOKEN } from './probe.mjs';

const REPO = 'https://github.com/Nature-Technologies/sia-plugin.git';
const DEFAULT_URL = 'https://sia.inworkglobal.com/mcp';
const isWindows = process.platform === 'win32';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: npx github:Nature-Technologies/sia-plugin [--url https://<host>/mcp] [--token | --token-stdin]

Installs the sia plugin into every agent found (claude, codex, opencode). You then connect in the browser.
  --url          ShipItAnyway MCP endpoint (default ${DEFAULT_URL})
  --token        Ask for an API token and store it (CI, machines without a browser, service accounts)
  --token-stdin  Read that token from stdin instead of prompting`);
  process.exit(0);
}
const urlIndex = args.indexOf('--url');
const url = urlIndex >= 0 ? args[urlIndex + 1] : DEFAULT_URL;
if (!/^https?:\/\/\S+$/.test(url ?? '')) fail('--url needs an http(s) URL, e.g. https://sia.example.com/mcp');
const customUrl = url !== DEFAULT_URL;

function fail(message) {
  console.error(`✘ ${message}`);
  process.exit(1);
}

function run(cmd, cmdArgs, env = process.env) {
  // Windows installs these CLIs as .cmd shims, which only start through a shell. Arguments are fixed strings.
  return spawnSync(cmd, cmdArgs, { encoding: 'utf8', shell: isWindows, env });
}

function promptHidden(question) {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) fail('No terminal to prompt in. Pipe the token in with --token-stdin.');
  return new Promise((resolve) => {
    let value = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\u0003') { stdin.setRawMode(false); stdout.write('\n'); process.exit(130); }
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false); stdin.pause(); stdin.off('data', onData); stdout.write('\n');
          return resolve(value.trim());
        }
        value = ch === '\u007f' || ch === '\b' ? value.slice(0, -1) : value + ch;
      }
    };
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    stdin.on('data', onData);
  });
}

// False when the server rejects the token.
async function checkToken(token) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'initialize',
        params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'sia-installer', version: '1' } },
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    console.warn(`! Could not reach ${url} (${error.cause?.code ?? error.message}); using the token unchecked.`);
    return true;
  }
  if (res.status === 401 || res.status === 403) return false;
  if (!res.ok) { console.warn(`! ${url} answered HTTP ${res.status}; using the token anyway.`); return true; }
  console.log(`✔ Token accepted by ${url}`);
  const sessionId = res.headers.get('mcp-session-id');
  await res.body?.cancel().catch(() => {}); // the initialize reply is not needed: never leave it half-read
  // The server shows only the tools the token's scopes allow: say whether the ones the plugin needs are there.
  const line = describeTools(await probeTools({ url, token, sessionId }));
  if (line) (line.level === 'warn' ? console.warn : console.log)(line.text);
  return true;
}

const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});

// Files that hold the token are made owner-only: `mode` alone only applies when the file is created.
function write(file, text, secret = true) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text, secret ? { mode: 0o600 } : {});
  if (secret) chmodSync(file, 0o600);
}

function setupClaude(token) {
  const file = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude'), 'settings.json');
  let settings;
  try { settings = readJson(file); } catch { return `could not parse ${file}; fix it and run again`; }
  // Without a token, one saved earlier belongs to another server or no longer works: remove it.
  // A token from the environment may come from this very file: leave it.
  if (!inEnvironment && (token || customUrl || settings.env?.SIA_MCP_URL || settings.env?.SIA_MCP_TOKEN)) {
    settings.env = { ...settings.env };
    if (token) settings.env.SIA_MCP_TOKEN = token; else delete settings.env.SIA_MCP_TOKEN;
    if (customUrl) settings.env.SIA_MCP_URL = url; else delete settings.env.SIA_MCP_URL;
    write(file, `${JSON.stringify(settings, null, 2)}\n`);
    if (token) stored.push(file);
  }

  const env = { ...process.env, CLAUDE_CODE_PLUGIN_PREFER_HTTPS: '1' };
  for (const step of [['plugin', 'marketplace', 'add', REPO], ['plugin', 'install', 'sia@sia']]) {
    const r = run('claude', step, env);
    if (r.status !== 0) return `\`claude ${step.join(' ')}\` failed: ${(r.stderr || r.stdout).trim().split('\n').pop()}`;
  }
  // Check with the token from settings.json only, so a token in this shell can't make it pass.
  delete env.SIA_MCP_TOKEN;
  delete env.SIA_MCP_URL;
  const check = run('claude', ['mcp', 'get', 'plugin:sia:shipitanyway'], env);
  const fine = token ? /Connected/ : /Connected|Needs authentication/;
  return fine.test(check.stdout) ? null : `installed, but \`claude mcp get plugin:sia:shipitanyway\` does not show ${token ? 'Connected' : 'Needs authentication'}`;
}

function setupCodex(token) {
  for (const step of [['plugin', 'marketplace', 'add', REPO], ['plugin', 'add', 'sia@sia']]) {
    const r = run('codex', step);
    if (r.status !== 0) return `\`codex ${step.join(' ')}\` failed: ${(r.stderr || r.stdout).trim().split('\n').pop()}`;
  }
  // A user-level server with the plugin's name overrides the plugin's, which can only read the token from the
  // environment. Drop any earlier copy of the table (and its subtables) before appending the new one.
  const file = path.join(process.env.CODEX_HOME || path.join(homedir(), '.codex'), 'config.toml');
  const old = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const kept = old.replace(CODEX_TABLE, '');
  if (!token && !customUrl) { // the plugin's own entry signs in through the browser (or reads SIA_MCP_TOKEN)
    if (kept !== old) write(file, kept);
    return null;
  }
  const table = `[mcp_servers.shipitanyway]\nurl = ${JSON.stringify(url)}\n${token ? `http_headers = { Authorization = ${JSON.stringify(`Bearer ${token}`)} }\n` : inEnvironment ? 'env_http_headers = { "X-SIA-Token" = "SIA_MCP_TOKEN" }\n' : ''}`;
  write(file, `${kept.trimEnd()}${kept.trim() ? '\n\n' : ''}${table}`);
  if (token) stored.push(file);
  return null;
}

function setUserEnv(token) {
  const vars = { ...(token && { SIA_MCP_TOKEN: token }), ...(customUrl && { SIA_MCP_URL: url }) };
  if (inEnvironment) return null; // already set for every agent
  if (isWindows) {
    // Values travel in the child's environment, never on its command line. An unset SIA_SET_SIA_MCP_URL clears
    // a custom URL left by an earlier run.
    if (!token && !customUrl && !process.env.SIA_MCP_TOKEN && !process.env.SIA_MCP_URL) return null; // nothing to set or clear
    const script = ['SIA_MCP_TOKEN', 'SIA_MCP_URL']
      .map((name) => `[Environment]::SetEnvironmentVariable('${name}', $env:SIA_SET_${name}, 'User')`).join('; ');
    const env = { ...process.env, ...Object.fromEntries(Object.entries(vars).map(([k, v]) => [`SIA_SET_${k}`, v])) };
    const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', env });
    if (r.status !== 0) return `could not set the user environment variable: ${r.stderr.trim()}`;
    if (token) stored.push('Windows user environment (SIA_MCP_TOKEN)');
    return null;
  }
  const shell = path.basename(process.env.SHELL || '');
  if (shell === 'fish' && !Object.keys(vars).length) return null;
  if (shell === 'fish') return `fish is not supported; run: ${Object.keys(vars).map((k) => `set -Ux ${k} <${k === 'SIA_MCP_URL' ? 'url' : 'token'}>`).join('; ')}`;
  // Shell profiles are usually world-readable, so the token goes in its own owner-only file that they source.
  const envFile = path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), '.config'), 'sia', 'env');
  if (!Object.keys(vars).length && !existsSync(envFile)) return null;
  mkdirSync(path.dirname(envFile), { recursive: true, mode: 0o700 });
  write(envFile, `${Object.entries(vars).map(([k, v]) => `export ${k}='${v}'`).join('\n')}\n`);
  if (token) stored.push(envFile);
  const files = shell === 'zsh' ? ['.zshrc'] : ['.bashrc', process.platform === 'darwin' ? '.bash_profile' : '.profile'];
  const block = `# >>> sia-plugin >>>\n[ -f "${envFile}" ] && . "${envFile}"\n# <<< sia-plugin <<<\n`;
  for (const name of files) {
    const file = path.join(homedir(), name);
    const old = existsSync(file) ? readFileSync(file, 'utf8') : '';
    const kept = old.replace(/# >>> sia-plugin >>>[^]*?# <<< sia-plugin <<<\n?/g, '');
    write(file, `${kept}${kept && !kept.endsWith('\n') ? '\n' : ''}${block}`, false);
  }
  return null;
}

function setupOpenCode(token) {
  const r = run('opencode', ['plugin', 'add', `git+${REPO}`]);
  if (r.status !== 0) return `\`opencode plugin add\` failed: ${(r.stderr || r.stdout).trim().split('\n').pop()}`;
  // OpenCode's MCP config is built by the plugin from its own environment, so it needs a real variable.
  return setUserEnv(token);
}

const agents = [
  ['Claude Code', 'claude', setupClaude],
  ['Codex', 'codex', setupCodex],
  ['OpenCode', 'opencode', setupOpenCode],
].filter(([, cmd]) => run(cmd, ['--version']).status === 0);
if (!agents.length) fail('None of claude, codex or opencode is on PATH. Install one, then run this again.');
console.log(`Found: ${agents.map(([name]) => name).join(', ')}`);

const readText = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
function findSaved() {
  let claudeEnv = {};
  try { claudeEnv = readJson(path.join(process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude'), 'settings.json')).env ?? {}; } catch { /* setupClaude reports the broken file */ }
  return savedTokens({
    env: process.env, claudeEnv, url, defaultUrl: DEFAULT_URL,
    codexToml: readText(path.join(process.env.CODEX_HOME || path.join(homedir(), '.codex'), 'config.toml')),
    siaEnv: readText(path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), '.config'), 'sia', 'env')),
  });
}
const askToken = () => promptHidden('ShipItAnyway MCP token (sia_…, from ShipItAnyway → Access): ');

// A token the person typed in: a wrong one stops the install.
async function typed(value) {
  if (!TOKEN.test(value)) fail('That does not look like a ShipItAnyway token (sia_…).');
  if (!await checkToken(value)) fail(`${url} rejected the token. Create a new one in ShipItAnyway → Access, or run without --token to connect in the browser.`);
  return value;
}

let token = null;
let inEnvironment = false; // SIA_MCP_TOKEN is set and every agent reads it: nothing to store
if (args.includes('--token-stdin')) token = await typed(readFileSync(0, 'utf8').trim());
else if (args.includes('--token')) token = await typed(await askToken());
else {
  let saved = null;
  for (const s of findSaved()) {
    if (await checkToken(s.token)) { saved = s; break; }
    console.warn(`! The saved token ${s.token.slice(0, 8)}… no longer works on ${url}. Ignoring it.`);
  }
  if (saved) {
    inEnvironment = saved.from === 'environment';
    if (!inEnvironment) token = saved.token;
    console.log(`Using the token that is already ${inEnvironment ? 'set in SIA_MCP_TOKEN' : 'stored'}. Run with --token to change it.`);
  } else {
    const auth = await probeAuth({ url });
    if (auth === 'token-only') {
      console.log(`${url} has no browser sign-in yet, so it needs an API token.`);
      token = await typed(await askToken());
    } else if (!auth) console.warn(`! Could not check ${url}; installing without a token.`);
  }
}

const stored = [];
let failed = false;
for (const [name, , setup] of agents) {
  const problem = setup(token);
  console.log(problem ? `✘ ${name}: ${problem}` : `✔ ${name}`);
  failed ||= Boolean(problem);
}

if (token) {
  console.log(`\nThe token is stored in plain text in:\n${stored.map((s) => `  ${s}`).join('\n')}`);
  console.log('Restart open terminals, IDEs and agent apps so they pick it up.');
} else if (!inEnvironment) {
  const LOGIN = { 'Claude Code': 'claude mcp login plugin:sia:shipitanyway', Codex: 'codex mcp login shipitanyway', OpenCode: 'opencode mcp auth shipitanyway' };
  console.log(`\nRestart open agent apps, then connect in the browser:\n${agents.map(([name]) => `  ${name}: ${LOGIN[name]}`).join('\n')}`);
  if (agents.length > 1) console.log('Sign in once in each agent. They all share one key.');
}
if (process.env.SIA_MCP_TOKEN && !inEnvironment && process.env.SIA_MCP_TOKEN !== token) {
  console.warn(`! SIA_MCP_TOKEN is still set in this terminal, with a token that is not for ${url} or no longer works. Agents started from here would send it. Unset it, and remove it from your shell profile if it is there.`);
}
if (agents.some(([name]) => name === 'OpenCode')) console.log('OpenCode: also run `opencode service restart`.');
if (token) console.log('Run this again with --token to replace the token.');
if (failed) process.exit(1);
