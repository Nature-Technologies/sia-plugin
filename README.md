# sia-plugin

ShipItAnyway for coding agents. One repository, installable in **Claude Code**, **Codex** and **OpenCode**:

- **MCP connection** to a hosted ShipItAnyway server (`shipitanyway`), authenticated with a bearer token from
  the `SIA_MCP_TOKEN` environment variable.
- **Skills** in `skills/` (Agent Skills format, `SKILL.md`):
  - `sia-mcp-website-testing`: explore a site and author, harden, run and schedule browser checks (references:
    tool reference, steps and selectors, recipes).
  - `sia-mcp-run-debugging`: find out why a run failed, hung or flaked, from its steps, screenshots and trace
    (references: error catalog, artifacts; `scripts/trace-summary.mjs` summarises a trace with Node).
- **Auto-update** in each harness (see below).

The MCP server itself is part of the ShipItAnyway app (`mcp-server/` in the main repo). This plugin only connects to it.

## Before you install

1. **Token.** In ShipItAnyway, open Access and create an MCP token (`sia_…`). Set it as an environment
   variable in the shell or OS profile your agent starts from. Never commit it.

   ```bash
   export SIA_MCP_TOKEN=sia_xxx            # macOS / Linux
   setx SIA_MCP_TOKEN sia_xxx              # Windows (new terminals)
   ```

2. **Server URL (self-hosted only).** The default is `https://sia.inworkglobal.com/mcp`. For another
   instance, set `SIA_MCP_URL=https://<host>/mcp` (Claude Code, OpenCode). For Codex, see
   [Codex: other server](#codex-other-server).

3. **Repository access.** This repository is private. Installs and updates run `git` without prompting, so
   your machine needs a stored GitHub credential:

   ```bash
   gh auth login && gh auth setup-git
   ```

## Claude Code

```bash
export CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1   # skip the SSH probe if you have no GitHub SSH key
claude plugin marketplace add https://github.com/Nature-Technologies/sia-plugin.git
claude plugin install sia@sia
```

Check it: `claude mcp list` shows `plugin:sia:shipitanyway … ✔ Connected`. Tools appear as
`mcp__plugin_sia_shipitanyway__*`.

**Updates.** The plugin has no `version`, so every commit on `main` is a release. A `SessionStart` hook runs
`claude plugin marketplace update sia && claude plugin update sia@sia` in the background each time a session starts,
and the update applies from the next session (a session that ends within a few seconds, such as a quick
`claude -p`, stops the hook before it finishes). You can also turn on Claude Code's own background updates: `/plugin` → Marketplaces → `sia` →
Enable auto-update. Manual update: the same two commands.

## Codex

```bash
codex plugin marketplace add https://github.com/Nature-Technologies/sia-plugin.git
codex plugin add sia@sia
```

Check it: `codex mcp list` shows `shipitanyway … SIA_MCP_TOKEN … Bearer token`.

**Updates.** Codex upgrades git marketplaces in the background each time it starts, so a new commit on `main`
applies from the next session. Nothing to enable. Manual update: `codex plugin marketplace upgrade sia`.

### Codex: other server

Codex plugin MCP config has no URL variables. To use another instance, add a server with the same name to
`~/.codex/config.toml`; it overrides the plugin's:

```toml
[mcp_servers.shipitanyway]
url = "https://<host>/mcp"
bearer_token_env_var = "SIA_MCP_TOKEN"
```

## OpenCode (v2)

```bash
opencode plugin add git+https://github.com/Nature-Technologies/sia-plugin.git
```

Check it: `opencode plugin list` shows `sia`, and `opencode mcp list` shows `✓ shipitanyway connected`.

**Updates.** Each time OpenCode loads the plugin, it runs
`opencode plugin update git+https://github.com/Nature-Technologies/sia-plugin.git` in the background. A newer
commit is installed and the plugin reloads. Install with exactly the specifier above. If you installed it with a
different one, set `SIA_PLUGIN_SPEC` to that specifier. Set `SIA_PLUGIN_NO_UPDATE=1` to turn updates off. Manual
update: the same `opencode plugin update …` command.

## Other agents

Any agent that reads Agent Skills can use `skills/` directly. Copy or link each folder in `skills/` into
its skills folder (`~/.agents/skills`, `~/.claude/skills`, …). Then register the MCP server as streamable HTTP
at the URL above, with the header `Authorization: Bearer <SIA_MCP_TOKEN>`. Update with `git pull`.

## Layout

| Path | Used by |
| --- | --- |
| `skills/<name>/SKILL.md` | all harnesses |
| `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` | Claude Code; Codex reads the marketplace too |
| `.mcp.json`, `claude/hooks.json` | Claude Code (the hook lives outside `hooks/`, which Codex would also load) |
| `.codex-plugin/plugin.json`, `codex/mcp.json` | Codex |
| `package.json`, `opencode/index.js` | OpenCode |

## Adding a skill

Create `skills/<name>/SKILL.md`, with `name` (lowercase, hyphens, the same as the folder) and a `description` of
when to use it. All three harnesses pick it up. Merge to `main`, and users receive it on their next update.
