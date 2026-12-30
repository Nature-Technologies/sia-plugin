// The installer's tool probe. The MCP server shows only the tools a token's scopes allow, and 4 discovery tools need no
// scope at all, so "how many tools" says little: what matters is whether the tools the plugin's skills rely on are
// there. Informational only: every failure returns null and the token is stored either way.

/** Tools the skills cannot work without: find, read, record, save, edit and run checks, read results. */
export const CORE_TOOLS = ['list_tests', 'get_test', 'start_recording', 'save_test', 'update_test', 'trigger_run', 'get_run'];

const MAX_PAGES = 20;

// The JSON-RPC response with this id, from a JSON body or from the SSE event whose data holds it (a server may send
// notifications first).
function responseFor(text, id) {
  const candidates = text.trim().startsWith('{')
    ? [text]
    : text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5));
  for (const c of candidates) {
    try { const j = JSON.parse(c); if (j && j.id === id) return j; } catch { /* not this one */ }
  }
  return null;
}

/**
 * Lists every tool the session's token unlocks (following nextCursor) and the CORE_TOOLS it lacks; null on any failure.
 * Always ends the session (DELETE), so a probe never leaves one open on the server.
 */
export async function probeTools({ url, token, sessionId, fetchImpl = fetch }) {
  if (!sessionId) return null;
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${token}`, 'mcp-session-id': sessionId };
  const post = (body) => fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  try {
    await (await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).body?.cancel();
    const names = [];
    let cursor;
    for (let page = 0; page < MAX_PAGES; page++) {
      const id = 2 + page;
      const res = await post({ jsonrpc: '2.0', id, method: 'tools/list', ...(cursor ? { params: { cursor } } : {}) });
      const json = responseFor(await res.text(), id);
      if (!Array.isArray(json?.result?.tools)) return null;
      names.push(...json.result.tools.map((t) => t.name));
      cursor = json.result.nextCursor;
      if (!cursor) break;
    }
    return { count: names.length, missing: CORE_TOOLS.filter((n) => !names.includes(n)) };
  } catch {
    return null;
  } finally {
    await fetchImpl(url, { method: 'DELETE', headers: { Authorization: `Bearer ${token}`, 'mcp-session-id': sessionId }, signal: AbortSignal.timeout(5000) })
      .then((r) => r.body?.cancel()).catch(() => {});
  }
}

/** Tokens are written into JSON, TOML and shell files: this keeps them free of characters that need quoting. */
export const TOKEN = /^sia_[A-Za-z0-9_-]+$/;

/** The plugin's Codex table (and its subtables) in config.toml. */
export const CODEX_TABLE = /^\[mcp_servers\.shipitanyway(\.[^\]]*)?\][^]*?(?=^\[(?!mcp_servers\.shipitanyway[.\]])|(?![^]))/gm;

/**
 * The tokens from earlier setups, best place first. Only well-formed ones saved for this server: a token is never sent to another.
 * `from` is 'environment' when the agents already read it from there, so it need not be written anywhere.
 */
export function savedTokens({ env, claudeEnv, codexToml, siaEnv, url, defaultUrl }) {
  const table = (codexToml.match(CODEX_TABLE) ?? []).join('\n');
  const shell = (name) => new RegExp(`^export ${name}='([^']*)'`, 'm').exec(siaEnv)?.[1];
  const places = [
    ['environment', env.SIA_MCP_TOKEN, env.SIA_MCP_URL],
    ['file', claudeEnv.SIA_MCP_TOKEN, claudeEnv.SIA_MCP_URL],
    ['file', /Bearer (sia_[A-Za-z0-9_-]+)/.exec(table)?.[1], /^url = "([^"]*)"/m.exec(table)?.[1]],
    ['file', shell('SIA_MCP_TOKEN'), shell('SIA_MCP_URL')],
  ];
  return places.filter(([, token, savedUrl], i) => TOKEN.test(token ?? '') && (savedUrl || defaultUrl) === url
    && places.findIndex(([, t, u]) => t === token && (u || defaultUrl) === url) === i)
    .map(([from, token]) => ({ token, from }));
}

/** How people without a token connect: 'browser' when the server points to its sign-in, 'token-only' when it does not, null when it did not answer. */
export async function probeAuth({ url, fetchImpl = fetch }) {
  try {
    const res = await fetchImpl(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }), signal: AbortSignal.timeout(15000),
    });
    await res.body?.cancel().catch(() => {});
    if (res.status !== 401) return null;
    return /resource_metadata=/.test(res.headers.get('www-authenticate') ?? '') ? 'browser' : 'token-only';
  } catch {
    return null;
  }
}

/** The installer's line for a probe result; a hint only when tools the plugin needs are missing. */
export function describeTools(result) {
  if (!result) return null;
  if (result.missing.length === 0) return { level: 'ok', text: `✔ The token unlocks ${result.count} tools.` };
  return {
    level: 'warn',
    text: `! The token unlocks ${result.count} tools but not ${result.missing.join(', ')}, which the plugin needs. In ShipItAnyway → Access, edit the token and choose the "SIA plugin (MCP)" preset (the token's user also needs those scopes in their role).`,
  };
}
