---
name: sia-mcp-website-testing
description: Use when testing a real website with the ShipItAnyway MCP (tools such as list_projects, start_recording, trigger_run, get_run; named mcp__shipitanyway__* or mcp__plugin_sia_shipitanyway__* depending on the harness) — authoring browser checks, saved logins (identities), suites, schedules, waits/signals, running them, and debugging a failed or slow run from its steps, screenshots and trace. Also use when asked to "dogfood", "regression-test a site", "write a check", or "why did this run fail" against ShipItAnyway.
---

# Testing a real website with the ShipItAnyway MCP

ShipItAnyway (SIA) runs Playwright checks on a shared worker pool. Over MCP you author checks, run them,
and read their evidence. This skill is the working method plus the traps that cost time in practice.

## 0. Orient first (never guess IDs)

1. `list_projects` → pick the project. `list_environments(projectId)` → env id + **variable keys** (values
   are write-only and never returned). `list_tests`, `list_suites`, `list_identities`.
2. Put URLs and credentials in an environment, never in steps: `create_environment` /
   `set_environment_variables` with keys like `BASE_URL`, `USER_USERNAME`, `USER_PASSWORD`. Steps use
   `{{BASE_URL}}`, `{{USER_PASSWORD}}`; the run masks them as `***` in results.
3. Throwaway work goes in a separate sandbox project, not the real one.

## 1. Author a check

Recording gives you real selectors; editing gives you precise steps. Use both.

```
start_recording(projectId, url="{{BASE_URL}}/login", environmentId)   # env resolves {{VAR}} in typed values
type(selector, "{{USER_USERNAME}}")      # the browser gets the value, the step keeps {{VAR}}
type(selector, "{{USER_PASSWORD}}")      # you never see the secret
click("page.getByRole('button', { name: 'Sign in' })")
navigate("{{BASE_URL}}/some/page")
observe()                                # accessibility snapshot + screenshot: read real names/roles here
save_test(name, environmentId)           # finishes the recording automatically
get_test(testId)                         # read step indices
update_test(testId, ops=[...])           # insert/replace/delete/move steps; set identityId, retries, quarantine
```

Tips:
- Logging in through the recorder with `{{VAR}}` values is how to explore pages as a given role without
  ever seeing the password. After `save_test`, delete the login steps and set `identityId` instead.
- Prefer role selectors: `page.getByRole('button', { name: 'Save' })`. Supported forms: `page.getByRole`,
  `getByText`, `getByLabel`, `getByPlaceholder`, `getByTestId`, `getByTitle`, `getByAltText`, `page.locator(css)`.
  No chaining (`.first()`, `.nth()` in the string): use `options.nth` or CSS `>>` inside `page.locator('…')`,
  e.g. `page.locator('tr:has-text("row-x") >> button:has-text("Delete")')`.
- Names match as **substrings** by default: `{ name: 'Dev' }` also matches a "https://dev.example.com"
  placeholder. Add `exact: true` when the run reports "selector ambiguous … matched 2 elements".
- `options.nth` (0-based) picks one of several identical matches on actions and single-element assertions.
- Assertions: `assertVisible/Hidden/Text/Value/URL/Title/Checked/Count/Attribute/Enabled`; `options.not`,
  `options.exact`, `options.timeout` (≤ 120000). `assertURL`/`waitForURL` expected is a regex unless exact.
- SPA navigation: after a click that navigates, `waitForURL` the target before asserting.
- Empty `expected` is rejected ("Expected value is required") — assert a real value.

## 2. Saved logins (identities) — log in once, reuse the session

1. Make a login check (fills `{{X_USERNAME}}`/`{{X_PASSWORD}}`, clicks sign in, `waitForURL` the landing page).
2. `create_identity(projectId, name, loginTestId, ttlMinutes, probeUrl, probeSelector)`. The probe is loaded
   to confirm a cached session still works; use the same selector syntax as steps.
3. `update_test(testId, identityId=…)` on every check that needs that user. One identity per role gives
   role-based (RBAC) checks: owner/editor/viewer/outsider.
4. `invalidate_identity(identityId)` forces a fresh login (e.g. after changing the probe).
- A check that **logs out** must use its own login, not an identity: server-side logout revokes the
  shared cached session for everyone else.

## 3. Checks that create things — `{{RUN_ID}}` and cleanup

- Name created objects `thing-{{RUN_ID}}` (run id; `<id>-<n>` on retry n) and delete them in the same check,
  then `assertHidden` the row. Reruns never collide.
- **Retries off** (`retryCount: 0`) for checks with side effects: a retry replays every step.
- Check the project for leftovers after failures (`list_tests`, `list_suites`, `list_environments`).

## 4. Waits and signals (multi-step / external events)

- `waitForSignal` step (value = signal name, `options.within` e.g. `15m`) or `durableWait` (`15m`/`2h`/`3d`)
  suspends the run. `get_run` → `status: SUSPENDED`, `currentWait`.
- `resume_run(runId, signal, data)` delivers it; later steps read `{{signal.<key>}}`. A wrong signal name is
  buffered, not delivered. `get_resume_url` only to hand the URL to an outside system (it is a credential).
- A check cannot start with a wait.

## 5. Run it

- `trigger_run(environmentId, testId | suiteId[, identityId][, ci])` → run ids. The worker pool runs a few at
  a time (default **3**); extra runs queue as PENDING.
- Poll `list_runs(projectId, since, status|trigger|testId filters)` — cheaper than `get_run` per run. Filter
  `status: FAILED` to see only problems.
- `cancel_run(runId)`: paused/queued runs end now; running runs stop before their next step.
- Suites: `create_suite` / `update_suite` / `delete_suite` (refused while a schedule uses it).
  Schedules: `create_schedule(projectId, name, cron, timezone, suiteId|testId, environmentId)`.
- Quarantine flaky checks (`update_test quarantined: true`): they keep running but don't fail suites/CI.

## 6. Debugging a failed or slow run

Work from evidence, in this order:

1. **`get_run(runId)`** — `error`, `stepResults[]` (status, `durationMs`, error per step), `previousAttempts`
   (errors of retried attempts), `identityLoginRunId`, `currentStep`, `stepsChanged` (check edited after
   the run — the shown steps are the current version).
2. **Read the message precisely.**
   - `selector ambiguous … matched N` → add `exact: true`, scope with CSS, or `options.nth`.
   - `selector not found` / `toBeVisible … element(s) not found` → wrong name, element not rendered yet,
     wrong page (check the step's screenshot), or a modal/default you didn't expect.
   - `strict mode violation … resolved to 2 elements` on an assertion → use `options.nth: 0`.
   - `Probe selector not found … after a fresh login` → the identity probe selector/URL is wrong.
   - `Expected value is required` → empty `expected`.
3. **Screenshots** — every step has one; the failing one ends in `_failed.png`. The paths in `get_run` are
   signed: download `https://<host>/api/screenshots/<path?exp&sig>` and view it.
4. **Trace** — `trace.downloadUrl` (signed `/api/traces/…zip`). Unzip and read:
   - `*.network`: one JSON per line; `snapshot.request.url/method`, `snapshot.response.status`, timing.
     Find the API call behind the failure: **403** = the user lacks access, **429** = rate limited (often the
     login limiter, 10/5 min per IP — all checks share the worker IP), **no POST at all** = the form blocked
     submit client-side (look for a validation toast in the screenshot).
   - `trace.trace`: `before`/`after` events per Playwright call (`method`, `params`, `error`). A step that
     takes ~30 s often shows a `waitForSelector … Timeout 30000ms` — find which call stalled.
5. **Slow step?** Compare `stepResults[].durationMs`; a confirm/OK click that takes 30 s can be a worker stall
   on older server versions — compare with a rerun before changing the check.
6. **Reproduce interactively**: `start_recording` at the failing page (log in via `{{VAR}}` typing), `observe()`
   to read the real DOM, try the selector with `click`/`assert`, then fix with `update_test` ops.
7. **Infra vs check bug**: a run that fails only when many run at once (pool of 3, rate limits) is load, not
   the check. Rerun alone before changing steps.

## 7. Hygiene

- Never paste credentials into steps or chat. Store them as env vars; rotate any temporary password through
  the app/API, not by echoing it.
- Spread scheduled suites that log in ≥ 30 min apart (login limit 10 / 5 min per IP).
- Delete scratch suites/checks you created; report what you left behind.
