# sia-plugin

ShipItAnyway for coding agents. One repository, installable in **Claude Code**, **Codex**, **OpenCode** and **Antigravity** (on its own or inside T3 Code):

- **MCP connection** to a hosted ShipItAnyway server (`shipitanyway`), authenticated with a bearer token from
  the `SIA_MCP_TOKEN` environment variable.
- **Skills** in `skills/` (Agent Skills format, `SKILL.md`):
  - `sia-system-model`: model an unfamiliar system from its code, its requirements, a live site or a mix, as an
    end-user ontology with Mermaid diagrams, a requirements gap list and a check plan (references: model
    template, extraction guide).
  - `sia-mcp-website-testing`: explore a site and author, harden, run and schedule browser checks, including
    manual and hybrid checks with descriptions for testers, UI tests and layout rules (screens, sizes, pictures),
    and product flows across apps and logins
    (references: tool reference, steps and selectors, recipes, manual and hybrid, flows and products,
    describing existing checks, screen sizes and UI tests).
  - `sia-mcp-api-testing`: write API tests (request steps, no browser) by trying requests with
    `send_api_request` or importing an OpenAPI, Postman, cURL or SIA JSON file, chain a login token, clean up, poll,
    then prove them with runs and compare each request's expected result with the response (references: request
    steps, patterns, import).
  - `sia-mcp-run-debugging`: find out why a run failed, hung or flaked, from its steps, screenshots and trace, including UI test problems and picture changes
    (references: error catalog, artifacts; `scripts/trace-summary.mjs` summarises a trace with Node).
  - `sia-full-product-qa`: test a whole product or app end to end from one request: triage, a model of every app
    and its hand-offs, one checkpoint with the user, parallel build of every check and flow as drafts proven by
    two real runs, standard suites and schedules, and a coverage report (references: the two phase guides, model-agent brief,
    work-package brief, coverage report with the `.sia/triage.md`, `.sia/plan.md` and `.sia/coverage.md` formats).
- **Auto-update** in each harness (see below).

The MCP server itself is part of the ShipItAnyway app (`mcp-server/` in the main repo). This plugin only connects to it.

## Quick install

Needs Node 18+, GitHub access to this repository (`gh auth login && gh auth setup-git`), and an API token from
ShipItAnyway → Access, created with the **SIA plugin (MCP)** preset.

```bash
npx github:Nature-Technologies/sia-plugin
```

It finds which of `claude`, `codex`, `opencode` and `agy` are installed, asks for the token (hidden), checks it against
the server, installs the plugin in each agent, and stores the token where that agent reads it, desktop apps
included:

| Agent | Token stored in |
| --- | --- |
| Claude Code | `env` in `~/.claude/settings.json` |
| Codex | `[mcp_servers.shipitanyway]` in `~/.codex/config.toml` |
| OpenCode | user environment variable (Windows), or `~/.config/sia/env` (owner-only), loaded from `~/.zshrc` / `~/.bashrc` + `~/.profile` |
| Antigravity | `mcpServers.shipitanyway` in `~/.gemini/config/mcp_config.json` (owner-only); T3 Code copies it into its own profile |

Then restart open terminals and agent apps (OpenCode: `opencode service restart`). Run it again to replace the
token. Options: `--url https://<host>/mcp` for a self-hosted server; `--token-stdin` to pipe the token in
(for scripts, or a terminal where the hidden prompt doesn't work). The rest of this page is the manual setup.

## Before you install

1. **Token.** In ShipItAnyway, open Access → API tokens → New API token, and click the **SIA plugin (MCP)**
   preset (or leave the scopes empty for the user's full access). An existing token can be changed the same way with
   **Edit**. The server shows only the tools the token's scopes allow, and each tool needs every scope its row lists:

   | Scopes | Tools |
   | --- | --- |
   | none | `list_projects`, `list_organizations`, `list_products`, `get_product` |
   | `checks:read` | `list_tests`, `get_test`, `find_missing_text`, suites, identities (read), `get_crawl`, `list_ui_elements`, `get_ui_coverage`, `list_crawl_screens`, `get_layout_rules`, `get_layout_preview`, `get_health` (click-through health findings, needs health checks turned on in **Admin settings → MCP & plugin**) |
   | `checks:edit` | recording, saving checks, `create_test` (a check from steps, saved as a quarantined `[DRAFT]` and run once), suites, identities, tab tools, `save_value`, `accept_healed_selector`, `crawl_app` (safe crawl, needs the crawler turned on in **Admin settings → MCP & plugin**, and on for the app in its **Settings → MCP & plugin**, `plugin:manage`), `set_element_exclusion` (exclude a crawled element, with a reason), `generate_health_checks` and `set_health_ignore` (click-through health checks, need health checks on for the server and the app, same two places) |
   | `checks:read` + `checks:edit` | `upload` (files onto a page in a recording), `update_test`, `set_test_data_case`, `delete_test_data_case` |
   | `checks:read` + `runs:trigger` | `test_layout_rules` (try layout rules on a screen without saving them) |
   | `checks:read` + `layouts:edit` | `set_layout_rules` (save the layout rules of a project, needs `baseVersion` from `get_layout_rules`) |
   | `checks:edit` (API tests) | `send_api_request` (send one request step now; nothing saved), `import_api_tests` (OpenAPI, Postman, cURL, SIA JSON), `upload_api_file` (a file from the MCP server's `uploads` folder into the file store, for one saved check, flow or API test; also needs `checks:read`), `delete_api_file` |
   | `checks:read` (API files) | `list_api_files`, `get_api_file` (with the tests that use the file) |
   | `runs:read` | `list_runs`, `get_run`, `get_run_batch`, `get_run_exchanges` (an API run's requests and responses, masked) |
   | `runs:review` | `list_manual_tasks`, `get_manual_task` |
   | `flows:read` / `flows:edit` | read flows / create, record, change and delete flows (`save_flow` also needs `checks:edit`) |
   | `runs:trigger` | `trigger_run`, `run_flow`, `trigger_product_run`, `resume_run`, `cancel_run`, `get_resume_url`, `invalidate_identity` |
   | `environments:read` / `environments:edit` | read / create and change environments (project and product) |
   | `schedules:edit` | `create_schedule` |
   | `alerts:edit` | `create_channel` |
   | `project:manage` | `create_app`, `update_app` (admin only; not in the SIA plugin preset) |
   | `products:manage` | `create_product`, `update_product` (admin only; not in the SIA plugin preset) |

   Flow tools appear only when products are turned on. The token is also limited to its user's own roles, so the
   user needs these scopes too (`environments:edit` and `alerts:edit` are in the Admin role). The installer tells you
   how many tools the token unlocks.

   A person still does some things in the web app only: completing manual steps, reviewing runs, manual
   browser sessions, modules, and sharing environments or logins between apps.

   Store the token (`sia_…`) as the `SIA_MCP_TOKEN` environment variable (see [Setting the token](#setting-the-token)). Never commit it.

2. **Server URL (self-hosted only).** The default is `https://sia.inworkglobal.com/mcp`. For another
   instance, set `SIA_MCP_URL=https://<host>/mcp` (Claude Code, OpenCode). For Codex, see
   [Codex: other server](#codex-other-server).

3. **Repository access.** This repository is private. Installs and updates run `git` without prompting, so
   your machine needs a stored GitHub credential:

   ```bash
   gh auth login && gh auth setup-git
   ```

## Setting the token

The agent reads `SIA_MCP_TOKEN` from its own process environment when it starts. Set it once, then **restart
the terminal, IDE or agent app**: running programs keep their old environment.

These commands prompt for the token, so it never lands in your shell history.

**macOS / Linux** (use `~/.bashrc` for bash, `~/.profile` for desktop sessions on Linux):

```bash
printf 'SIA token: '; read -rs SIA_MCP_TOKEN; echo
echo "export SIA_MCP_TOKEN='$SIA_MCP_TOKEN'" >> ~/.zshrc
```

**Windows** (PowerShell; stored for your user, picked up by apps started afterwards):

```powershell
[Environment]::SetEnvironmentVariable('SIA_MCP_TOKEN', (Read-Host 'SIA token'), 'User')
```

### Desktop apps

Apps opened from the Dock, Launchpad or Finder on macOS (Claude desktop, Codex app, VS Code, JetBrains) do not
read `~/.zshrc`. Either start them from a terminal (`open -a "Visual Studio Code"`), or keep the token in the
agent's own config:

- **Claude Code:** add it to `~/.claude/settings.json`:

  ```json
  { "env": { "SIA_MCP_TOKEN": "sia_xxx" } }
  ```

- **Codex:** add a server with the same name to `~/.codex/config.toml`; it overrides the plugin's:

  ```toml
  [mcp_servers.shipitanyway]
  url = "https://sia.inworkglobal.com/mcp"
  http_headers = { Authorization = "Bearer sia_xxx" }
  ```

- **OpenCode:** environment only. Start it from a terminal.

Both files are in your home directory, not in a repository. Keep it that way: never put the token in a
project's `.claude/settings.json` or `.codex/config.toml`, which are usually committed. The token is stored in
plain text either way; if a file leaks, revoke the token in ShipItAnyway → Access.

### When the token is missing

| Agent | What you see |
| --- | --- |
| Claude Code | `claude mcp list`: `plugin:sia:shipitanyway … ✘ Failed to connect … HTTP 401` |
| Codex | No error: the `shipitanyway` tools are simply absent |
| OpenCode | `opencode mcp list`: `✗ shipitanyway  failed: … (HTTP 401)` |
| Antigravity | `agy mcp list` does not show `shipitanyway` |

Check from the same place the agent starts: `echo ${SIA_MCP_TOKEN:+set}` (macOS/Linux) or
`[bool]$env:SIA_MCP_TOKEN` (PowerShell). An app started from the Dock or Start menu may still not see it;
restart it after setting the variable, or use its config file as above.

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

## Antigravity

Needs `agy` 1.6 or newer (`agy update`); older versions reject the plugin ("missing plugin.json").

```bash
agy plugin install https://github.com/Nature-Technologies/sia-plugin
agy mcp add --header "Authorization: Bearer sia_xxx" shipitanyway https://sia.inworkglobal.com/mcp
```

The plugin carries the skills only. The MCP server goes in your own Antigravity config, because a plugin server
that needs a token stays switched off until it is pasted into `agy`'s interactive `/plugin` dialog, and T3 Code
has no such dialog. The `npx` installer does both steps without putting the token on a command line, and
handles T3 Code as below. Use your own server's URL if you self-host.

Check it: `agy plugin list` shows `sia` with `"enabled": true`, and `agy mcp list` shows `shipitanyway`.

**T3 Code.** T3 Code runs Antigravity with a profile of its own,
`~/.t3/userdata/providers/antigravity/<id>/config`. It copies your `mcp_config.json` there when it starts, so the
server needs nothing more, but it does not copy plugins. The `npx` installer copies the plugin into each profile
and turns it on there. By hand: copy `~/.gemini/config/plugins/sia` to `<profile>/config/plugins/sia`, and set
`"plugins": { "sia": { "enabled": true } }` in `<profile>/config/config.json`. Then start a new Antigravity thread.

**Updates.** Antigravity does not update plugins installed from git. Rerun the `npx` installer, which also
refreshes the T3 Code copies.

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
| `.antigravity-plugin/plugin.json` | Antigravity (skills only; it ignores `.mcp.json`) |
| `bin/install.mjs` | `npx` installer for all four |

## Adding a skill

Create `skills/<name>/SKILL.md`, with `name` (lowercase, hyphens, the same as the folder) and a `description` of
when to use it. All four harnesses pick it up. Antigravity loads only the first 24,000 bytes of a `SKILL.md` body; keep bodies under that and move detail to `references/`. Merge to `main`, and users receive it on their next update.
