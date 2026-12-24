#!/usr/bin/env node
// Installs the sia plugin into Claude Code, Codex, OpenCode and Antigravity, and stores the ShipItAnyway MCP token where each
// one reads it. Safe to run again: it replaces the stored token and leaves the installs alone.
//   npx github:Nature-Technologies/sia-plugin [--url https://<host>/mcp] [--token-stdin]
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { describeTools, probeTools } from './probe.mjs';

const REPO = 'https://github.com/Nature-Technologies/sia-plugin.git';
const DEFAULT_URL = 'https://sia.inworkglobal.com/mcp';
const isWindows = process.platform === 'win32';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: npx github:Nature-Technologies/sia-plugin [--url https://<host>/mcp] [--token-stdin]

Installs the sia plugin into every agent found (claude, codex, opencode, agy) and stores your MCP token.
  --url          ShipItAnyway MCP endpoint (default ${DEFAULT_URL})
  --token-stdin  Read the token from stdin instead of prompting`);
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
    console.warn(`! Could not reach ${url} (${error.cause?.code ?? error.message}); storing the token unchecked.`);
    return;
  }
  if (res.status === 401 || res.status === 403) fail(`${url} rejected the token (HTTP ${res.status}). Create a new one in ShipItAnyway → Access.`);
  if (!res.ok) { console.warn(`! ${url} answered HTTP ${res.status}; storing the token anyway.`); return; }
  console.log(`✔ Token accepted by ${url}`);
  const sessionId = res.headers.get('mcp-session-id');
  await res.body?.cancel().catch(() => {}); // the initialize reply is not needed: never leave it half-read
  // The server shows only the tools the token's scopes allow: say whether the ones the plugin needs are there.
  const line = describeTools(await probeTools({ url, token, sessionId }));
  if (line) (line.level === 'warn' ? console.warn : console.log)(line.text);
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
  settings.env = { ...settings.env, SIA_MCP_TOKEN: token };
  if (customUrl) settings.env.SIA_MCP_URL = url; else delete settings.env.SIA_MCP_URL;
  write(file, `${JSON.stringify(settings, null, 2)}\n`);
  stored.push(file);

  const env = { ...process.env, CLAUDE_CODE_PLUGIN_PREFER_HTTPS: '1' };
  for (const step of [['plugin', 'marketplace', 'add', REPO], ['plugin', 'install', 'sia@sia']]) {
    const r = run('claude', step, env);
    if (r.status !== 0) return `\`claude ${step.join(' ')}\` failed: ${(r.stderr || r.stdout).trim().split('\n').pop()}`;
  }
  // Check with the token from settings.json only, so a token in this shell can't make it pass.
  delete env.SIA_MCP_TOKEN;
  delete env.SIA_MCP_URL;
  const check = run('claude', ['mcp', 'get', 'plugin:sia:shipitanyway'], env);
  return /Connected/.test(check.stdout) ? null : 'installed, but `claude mcp get plugin:sia:shipitanyway` does not show Connected';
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
  const kept = old.replace(/^\[mcp_servers\.shipitanyway(\.[^\]]*)?\][^]*?(?=^\[(?!mcp_servers\.shipitanyway[.\]])|(?![^]))/gm, '');
  const table = `[mcp_servers.shipitanyway]\nurl = ${JSON.stringify(url)}\nhttp_headers = { Authorization = ${JSON.stringify(`Bearer ${token}`)} }\n`;
  write(file, `${kept.trimEnd()}${kept.trim() ? '\n\n' : ''}${table}`);
  stored.push(file);
  return null;
}

function setUserEnv(token) {
  const vars = { SIA_MCP_TOKEN: token, ...(customUrl && { SIA_MCP_URL: url }) };
  if (isWindows) {
    // Values travel in the child's environment, never on its command line. An unset SIA_SET_SIA_MCP_URL clears
    // a custom URL left by an earlier run.
    const script = ['SIA_MCP_TOKEN', 'SIA_MCP_URL']
      .map((name) => `[Environment]::SetEnvironmentVariable('${name}', $env:SIA_SET_${name}, 'User')`).join('; ');
    const env = { ...process.env, ...Object.fromEntries(Object.entries(vars).map(([k, v]) => [`SIA_SET_${k}`, v])) };
    const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', env });
    if (r.status !== 0) return `could not set the user environment variable: ${r.stderr.trim()}`;
    stored.push('Windows user environment (SIA_MCP_TOKEN)');
    return null;
  }
  const shell = path.basename(process.env.SHELL || '');
  if (shell === 'fish') return `fish is not supported; run: set -Ux SIA_MCP_TOKEN <token>`;
  // Shell profiles are usually world-readable, so the token goes in its own owner-only file that they source.
  const envFile = path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), '.config'), 'sia', 'env');
  mkdirSync(path.dirname(envFile), { recursive: true, mode: 0o700 });
  write(envFile, `${Object.entries(vars).map(([k, v]) => `export ${k}='${v}'`).join('\n')}\n`);
  stored.push(envFile);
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

const notes = [];
function setupAntigravity(token) {
  // agy reinstalls in place, so this also updates. The plugin carries only the skills: a plugin MCP server that needs a
  // token stays off until someone pastes it into agy's interactive /plugin dialog. The server goes in the user-level
  // config instead, as for Codex.
  const r = run('agy', ['plugin', 'install', REPO]);
  if (r.status !== 0) return `\`agy plugin install\` failed: ${(r.stderr || r.stdout).trim().split('\n').pop()}`;
  const config = path.join(homedir(), '.gemini', 'config');
  const file = path.join(config, 'mcp_config.json');
  let mcp;
  try { mcp = readJson(file); } catch { return `could not parse ${file}; fix it and run again`; }
  mcp.mcpServers = { ...mcp.mcpServers, shipitanyway: { serverUrl: url, headers: { Authorization: `Bearer ${token}` } } };
  write(file, `${JSON.stringify(mcp, null, 2)}\n`);
  stored.push(file);
  return copyToT3(path.join(config, 'plugins', 'sia'));
}

// T3 Code runs Antigravity with a profile of its own under ~/.t3. It copies the user-level mcp_config.json there at
// start, but not plugins, so each profile gets its own copy of the plugin, turned on.
function copyToT3(plugin) {
  const root = path.join(homedir(), '.t3', 'userdata', 'providers', 'antigravity');
  if (!existsSync(root)) return null;
  if (!existsSync(plugin)) return `installed, but ${plugin} is missing, so T3 Code did not get a copy`;
  const profiles = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory());
  for (const { name } of profiles) {
    const config = path.join(root, name, 'config');
    const target = path.join(config, 'plugins', 'sia');
    rmSync(target, { recursive: true, force: true });
    cpSync(plugin, target, { recursive: true });
    const file = path.join(config, 'config.json');
    let settings;
    try { settings = readJson(file); } catch { return `could not parse ${file}; fix it and run again`; }
    settings.plugins = { ...settings.plugins, sia: { ...settings.plugins?.sia, enabled: true } };
    write(file, `${JSON.stringify(settings, null, 2)}\n`, false);
  }
  if (profiles.length) notes.push(`Antigravity in T3 Code: copied to ${profiles.length} profile(s); start a new Antigravity thread.`);
  return null;
}

const agents = [
  ['Claude Code', 'claude', setupClaude],
  ['Codex', 'codex', setupCodex],
  ['OpenCode', 'opencode', setupOpenCode],
  ['Antigravity', 'agy', setupAntigravity],
].filter(([, cmd]) => run(cmd, ['--version']).status === 0);
if (!agents.length) fail('None of claude, codex, opencode or agy is on PATH. Install one, then run this again.');
console.log(`Found: ${agents.map(([name]) => name).join(', ')}`);

const token = args.includes('--token-stdin')
  ? readFileSync(0, 'utf8').trim()
  : await promptHidden('ShipItAnyway MCP token (sia_…, from ShipItAnyway → Access): ');
// The token is written into JSON, TOML and shell files; this keeps it free of characters that need quoting.
if (!/^sia_[A-Za-z0-9_-]+$/.test(token)) fail('That does not look like a ShipItAnyway token (sia_…).');
await checkToken(token);

const stored = [];
let failed = false;
for (const [name, , setup] of agents) {
  const problem = setup(token);
  console.log(problem ? `✘ ${name}: ${problem}` : `✔ ${name}`);
  failed ||= Boolean(problem);
}

if (stored.length) console.log(`\nThe token is stored in plain text in:\n${stored.map((s) => `  ${s}`).join('\n')}`);
console.log('Restart open terminals, IDEs and agent apps so they pick it up.');
if (agents.some(([name]) => name === 'OpenCode')) console.log('OpenCode: also run `opencode service restart`.');
for (const note of notes) console.log(note);
console.log('Run this again to replace the token.');
if (failed) process.exit(1);
