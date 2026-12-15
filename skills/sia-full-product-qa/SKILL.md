---
name: sia-full-product-qa
description: Use when the user wants a whole product or app tested end to end with ShipItAnyway — "test this product end to end", "test this app end to end", "complete QA", "full regression", "build the whole test suite", "make sure every button and action is tested". Runs the full pipeline like a senior QA, without "add more" rounds - triage of existing checks, a system model of every app with its cross-app hand-offs, ONE checkpoint with the user, parallel build of every check and flow as drafts proven by two real runs, standard suites and schedules, and a coverage report where every model item has a check, a flow or a stated reason. Not for writing a single check (sia-mcp-website-testing) or for a failed run (sia-mcp-run-debugging).
---

# Full-product QA from one request

One request ("test this product end to end") runs the whole pipeline, in order:
triage → model → **one checkpoint** with the user → build → run → suites, schedule and alerts → coverage report.
The work is done when every model item has a check or flow id, or a stated reason.

This skill orchestrates. The work itself follows the other skills:
- **sia-system-model**: the model, its `HOF-` hand-offs, `DATA-` test-data plan and check plan with Coverage.
- **sia-mcp-website-testing**: recording, building drafts (`create_test`, `create_flow`), suites, schedules, alerts.
- **sia-mcp-api-testing**: API tests of an app with an HTTP API (`send_api_request`, `save_test` with request steps, `import_api_tests`).
- **sia-mcp-run-debugging**: every failed run.

References (read when needed):
- `references/model-agent-brief.md`: the exact brief for each per-app model sub-agent (phase 1), and its return line.
  Phase 1 starts with the crawl (below); the brief hands each agent its app's inventory.
- `references/work-package-brief.md`: the exact brief for each build sub-agent, and its return line.
- `references/coverage-report.md`: the formats of `.sia/triage.md`, `.sia/plan.md` (the checkpoint page) and
  `.sia/coverage.md` (and `.sia/delta.md` in delta mode).

## Rules that never bend

- **Never make things up.** Selectors, text and rules come only from what was observed, a document, or the
  code. Otherwise write `[UNVERIFIED]` and ask (in the final message, not mid-pipeline).
- **Never put secret values anywhere**: not in steps, files, names or chat. Variable names only.
- Created data is named `…-{{RUN_ID}}` and deleted in the same check. `retryCount` is 0 for side-effect checks,
  1–2 for read-only ones.
- **Never save data on an account the `DATA-` plan did not clear** at the checkpoint, and never on an environment
  without `allowDataChanges: true` (`get_environment`), and never on one with `isProduction: true`. Both are needed: a write-enabled environment is a
  requirement, never a substitute, for the user's OK. No write-enabled environment: the package is
  `blocked: needs a write-enabled environment (ask a project admin)`. Write-mode crawls (`crawl_app` `mode: 'write'`)
  follow the same rule and need the user's OK each time.
- A JSON-built check or flow stays a quarantined `[DRAFT]` until two passing real runs. Never put a `[DRAFT]` in a
  suite.
- **Known-bug end state.** A check that fails twice with the same expected evidence of a real site bug is renamed
  without `[DRAFT] `, **stays `quarantined: true`**, gets Coverage `known bug: BUG-n`, and may go **only** into the
  app's "Known bugs (expected to fail)" suite.
- Every SIA file goes under `.sia/`.
- **Ask once.** The checkpoint (phase 3) is the only stop. After approval, keep going without asking. A missing
  credential does not stop the pipeline: mark the affected rows `blocked: missing <VAR>`, keep going, and name
  the variable in the final message (never ask for its value in chat).

## Context discipline

Big products overflow one conversation. Keep the orchestrator's context short:
- **The orchestrator never reads page snapshots itself.** It reads files under `.sia/` and result lines.
- **Crawls are the orchestrator's** (phase 1): it reads only `get_crawl` status and counts, never element lists,
  and keeps **at most 3 crawls queued or running** (the server's crawl queue is shared by every user).
- The model is built with **one sub-agent per app** (phase 1), each with `references/model-agent-brief.md`,
  **at most 3 at a time** (their read-only recordings share the same 5 slots).
- Building uses **one sub-agent per work package** (phase 4), **at most 3 at a time**. The 5 recording slots
  (`MAX_DRIVEN_SESSIONS`) are shared by every user of the backend; the cap leaves room for others.
- Debugging uses **one sub-agent per failing check** (phase 5).
- Build sub-agents return only the result line from `references/work-package-brief.md`:
  `CHK-id | testId | run1 | run2 | status | blank-text steps | [UNVERIFIED] items`.
- Sub-agents never start sub-agents of their own.
- **Hosts without a sub-agent tool** run the packages one after another, with the same briefs, and keep only the
  result lines afterwards.

## Phases

0. **Orient and triage.**
   - Run `list_products`, `list_projects`, suites, flows, `list_runs` for the last 30 days, and
     `find_missing_text`.
   - Rerun stale **read-only** suites once. Suites that write data wait: they run only after the checkpoint
     clears their `DATA-` accounts.
   - Sort each failing or flaky check into one of: fix the check, a known bug, or broken by environment.
   - Output: `.sia/triage.md`.
1. **Crawl, then model.**
   - Crawl every app once per role (identity) in safe mode, at most 3 crawls at a time. A failed crawl marks that
     app and role `blocked: crawl failed: <reason>`; the pipeline continues. No `crawl_app` tool, or the crawler is
     not enabled (or off for one app): model that app, or every app, by exploration, as before.
   - Run `sia-system-model` on every app, in parallel, one sub-agent per app, at most 3 at a time, each with its
     app's inventory: screens and capabilities come from the crawl.
   - Then a product pass that lists hand-offs (`HOF-`, sia-system-model step 2, items 8–9) and writes the test-data plan (`DATA-`, sia-system-model step 2, items 8–9).
2. **Plan.**
   - Derive the full check plan (`CHK-`) and flow plan (`FLW-`) mechanically from the model. Rules are in sia-system-model step 5.
   - Plan like a QA engineer: every `CAP-`, form, `RULE-`, `ST-` transition and `HOF-` gets at least one
     **positive** and one **negative** row (Kind column), or a negative row with Coverage `n/a: <why>`.
   - An app with an HTTP API (its own endpoints, an OpenAPI or Postman file) also gets `API` rows (Type column):
     its contract, auth refusals and error bodies, built as API tests.
   - Assign each item to a work package. A package is one app area, or one hand-off group, of at most about 8
     checks.
3. **Checkpoint (the only stop).** Show the user a short page containing:
   - counts per element, and positive / negative checks per app,
   - inventory counts per app and role (crawl status, screens, elements, screens modelled), blocked crawls included,
   - Conflicts and Req-only gaps,
   - the `DATA-` table (which accounts may be written, and what each may do),
   - `ELM-` checklist rows per app, and the creating rows blocked because their resource has `hasDelete: false`,
   - the planned suites and schedule,
   - the work packages.

   The user answers once. Items for accounts the user did not clear become `blocked: needs a writable test account`.
   Items whose environment lacks `allowDataChanges: true` (or has `isProduction: true`) are not dispatched, even when
   cleared: they become `blocked: needs a write-enabled environment (ask a project admin)`.
4. **Build.**
   - Dispatch one sub-agent per work package, at most 3 at a time.
     - `MAX_DRIVEN_SESSIONS` (5) is shared by every user of the backend, so the cap leaves room for others.
     - On a 429 "Too many active recording sessions", an agent waits the `Retry-After` time and tries again. It
       never fails the package for this.
   - Each brief contains:
     - the package's `CHK-` / `FLW-` rows,
     - the ids for environment, identity and project,
     - the rules of `sia-mcp-website-testing`, or for a package of `API` rows the rules of `sia-mcp-api-testing`.
   - Each agent explores live with its own `recordingId`, then builds with `create_test` / `create_flow`. An API
     package tries each request with `send_api_request` (or `import_api_tests` from the user's file) and saves with
     `save_test` (steps), then runs the same draft cycle and the Compare step of `sia-mcp-api-testing`.
   - Each agent returns only `CHK-id → test id, last two run ids, status, blank-text list, [UNVERIFIED] list`
     (format: the pipe line above).
   - With no sub-agent tool, the packages run one after another in the same way.
5. **Run.**
   - Each build agent already took its drafts to two passing runs ("Build from steps (drafts)" in sia-mcp-website-testing).
   - This phase reruns the full suites once, as a whole, to catch interference between checks (shared data,
     ordering). The "Known bugs" suite and checks already marked `known bug:` are not rerun.
   - Unexpected failures (checks or flows) go to `sia-mcp-run-debugging`, again one sub-agent per failure. Health
     suites never do: their failures are findings.
   - Health pass: for every crawled app and login, `generate_health_checks`, run its suite once, then `get_health`.
     Each finding becomes a `BUG-n` row; known noise goes to `set_health_ignore`.
   - If the model records a login or rate limit for the app under test, keep runs under it. SIA itself adds none
     for runs.
6. **Organise.** Create the standard suites per app, plus a product suite:

   | Suite | Contents | Schedule |
   |---|---|---|
   | `<App> Smoke (P1)` | P1 read-only checks | Nightly |
   | `<App> Regression (read-only)` | All read-only checks | Nightly |
   | `<App> Lifecycle (writes data, on demand)` | Side-effect checks | On demand |
   | `<App> Known bugs (expected to fail)` | Checks for known bugs | On demand |
   | `<Product> Flows` | Read-only flows | Nightly; on-demand flows are listed only |

   - Schedules are spread at least 30 minutes apart.
   - Add an alert channel if the user gave one at the checkpoint. If not, list it as a follow-up.
7. **Report.**
   - Write `.sia/coverage.md`: every model id with its check or flow id, or a reason, plus pass status.
   - The pipeline is **done** only when no row is empty.
   - The final message is short: counts, coverage %, bugs found, blocked items, and questions.

## How to run each phase

Order in practice: 0 → 1 → 2 → 3 → 4 → **suites** (the `create_suite` part of 6) → 5 → schedules and alerts (the
rest of 6) → 7. Suites exist before the phase-5 rerun, so the rerun runs them as a whole; schedules and alerts
come after it, so nothing is scheduled while checks are still being fixed.

**Phase 0.** Reuse what exists: environments, identities, suites, passing checks. A passing check that already
covers a plan row gets that row's Coverage in phase 2, not a new check. A known bug gets a `BUG-n` row in the
Bugs table of `.sia/triage.md` with the run id as evidence, and its check follows the known-bug end state. In a
fresh run the suites do not exist yet: record "move to Known bugs suite" as a pending action in
`.sia/triage.md` and do it in the suites step. Format: `references/coverage-report.md`.

**Delta mode (ShipItAnyway #117).** The user's wording decides. Use it when they ask to update coverage after a
release or a change ("what changed", "new release", "update the tests"); "full run" or "rebuild" (or "from scratch")
always runs the full pipeline. When they say neither, use delta mode if `.sia/system-model.md` already exists and the
apps were crawled before, and say so in your first message so they can ask for a full run instead. It needs
`recrawl_app` and `get_inventory_diff` in your tool list; without them, run the full pipeline. Delta mode runs every
phase, but only on what changed:
- **Phase 1a:** steps 1–3 of phase 1a still apply (no crawler, the production question for an `isProduction`
  environment, the roles to crawl and the signed-out rule), and so does step 2b. Then:
  - Re-crawl only rows with a `crawlId` and status `COMPLETED`, `PARTIAL` or `FAILED` in `.sia/crawls.md`, with
    `recrawl_app(projectId, environmentId, identityId, allowPosts: [])`. It repeats that scope's last crawl (start
    page, limits, include/exclude) in safe mode. The empty `allowPosts` keeps every earlier POST closed until the
    user says yes again, exactly as step 4 does; a `restore allowPosts: <list>` Note from an earlier checkpoint is
    passed as that list instead.
  - `not crawled` and `not allowed` rows are never re-crawled here: run steps 2–3 for them again, which may
    leave them as they are (a signed-out row of an app with identities stays `not crawled`).
  - Diff `list_identities` against the rows: a role with no row is new since the last run. Crawl it as in step 4
    (`crawl_app`); its row and its `.sia/delta.md` section are marked `added`.
  - A 404 from `recrawl_app` (no finished crawl of the scope) means: `crawl_app` as in step 4. A 409 means: wait
    on its `crawlId`. The 3-crawl limit and the waiting rules are the same.
- **After each crawl ends:** `get_inventory_diff(projectId, environmentId, identityId)`. Write its summary, `added`,
  `removed`, `changed`, `notComparedScreens` and `affectedChecks` to `.sia/delta.md` (format in
  `references/coverage-report.md`). An empty diff ("Nothing changed") means that role needs no new work.
- **Phase 1b:** a model agent runs only for an app with changes. Its brief gets the app's Delta lines from
  `.sia/delta.md`. It updates the app's existing `.sia/system-model-<app>.md`: added screens and elements get new
  ids, and changed elements keep their id with the change noted. Removed elements are marked `removed in <crawlId>`
  and are never deleted from the model.
- **Phase 2:** plan rows only for `added` elements whose coverage is `untested`, and for `changed` elements (a
  rename or a new risk class needs its check reviewed). Every other row keeps its Coverage.
- **Phase 3:** the checkpoint also lists `affectedChecks` as "review: may fail or be stale", with `removed` or
  `changed` for each. **Never delete or rewrite a check because its element was removed:** the user decides.
  Screens in `notComparedScreens` (a PARTIAL crawl) are listed as not compared.
- **Phases 4–7:** build and run only the delta packages. Then `get_ui_coverage` for every re-crawled role, as usual.

**Phase 1a: crawl.** The orchestrator crawls before any model agent starts. Write each result to `.sia/crawls.md`
(format in `references/coverage-report.md`); the orchestrator reads that file and `get_crawl` summaries only.
1. **No crawler.** `crawl_app` not in your tool list (an older server): start no crawl; every brief gets
   `Inventory: not available (older server)`. The first `crawl_app` answering "not enabled": stop crawling; every
   app without a finished crawl gets `Inventory: not enabled on the server`. A `crawl_app` answering "off for this
   app" affects that app only: it gets `Inventory: off for this app` (someone with `plugin:manage` can turn it on in the
   app's Settings → MCP & plugin) and the other apps are still crawled. These apps are modelled by exploration
   as before, get one row in `.sia/crawls.md` with that status, and the pipeline goes on.
2. **Production.** Read each app's environment with `get_environment`. For one with `isProduction: true`, ask the
   user once whether the safe crawler may run there (the only question before the checkpoint). "No": that app gets
   `Inventory: not allowed`.
2b. **Earlier crawls (#177).** When `list_crawls` is in your tool list, read it once per app and role before
   starting (`list_crawls(projectId, environmentId, identityId, limit: 1)`). If the latest crawl has a non-empty
   `allowPosts`, the user approved those read-only POSTs earlier: write `previous allowPosts: <n> endpoints` in that
   row's Note, with the list itself. Phase 3 asks whether to restore them.
   Never pass them yourself before the user answers.
3. **Roles to crawl.** One crawl per identity of the app's project (`list_identities`), each a role. An app with no
   identity gets one signed-out crawl (no `identityId`); an app with identities gets no signed-out crawl (its public
   pages come from the code). This replaces sia-system-model's "signed out first" in this pipeline. So the gap stays
   visible, such an app gets a row `signed out · not crawled (public pages from code)` in `.sia/crawls.md`, and the
   final message lists it with the other not-crawled rows.
4. **Start** each with `crawl_app(projectId, environmentId, identityId, mode: 'safe', allowPosts: [])`. Pass both
   every time: the server keeps `allowPosts` from the project's previous crawl when it is left out, so an empty list
   is what makes this crawl open no POST endpoint. Hold **at most 3 crawls queued or running**; start the next as
   one ends.
   - A `restore allowPosts: <list>` Note on that row of `.sia/crawls.md` (the user said yes at an earlier
     checkpoint): pass that list instead of `[]`, in a full run, in delta mode and in its 404 fallback alike. Keep
     the Note on the rewritten row until a crawl has used it; then replace it with `allowPosts restored: <n> endpoints`.
   - 409 "already queued or running for this scope": wait on the `crawlId` it returns (it counts toward the 3);
     start no second one; Note `existing crawl (<mode from get_crawl>)`. A `write` one is still used for the
     inventory (this run started no write); its Note reads `existing crawl (write), not started by this run` and
     shows on the checkpoint.
   - 429: wait the `Retry-After` time and try again; never mark the role blocked for this.
   - Any other refusal: that app and role is `blocked: crawl failed: <error>`.
5. **Wait.** Poll `get_crawl(crawlId)` (about every 30 seconds) until `COMPLETED`, `PARTIAL`, `FAILED` or
   `CANCELLED`.
   - `COMPLETED` or `PARTIAL`: usable. Record screens and elements; for `PARTIAL` its stop reason goes in Note. A
     `hint` (screens that load data by POST) goes in Note and becomes a question at the checkpoint; never add
     `allowPosts`.
   - `FAILED` or `CANCELLED`: that app and role is `blocked: crawl failed: <stop reason or first error>`. Keep going.
     A failure to sign in means the identity itself is broken: say so in the checkpoint's Note ("fix this login in
     the web app"); that role's checks would fail the same way.
   - Still `QUEUED` or `RUNNING` 30 minutes after you started it (or began waiting on it after a 409):
     `blocked: crawl failed: timed out (<status>)` for this run; that
     app's model agent may start without it. There is no tool to cancel a crawl, so it **still counts toward the 3**:
     keep polling it with the others and start a new crawl only when one really ends. If it ends later, its row
     keeps the blocked Note for this run, gets its final status and counts, and `finished later` is added to the Note
     (the next run uses it).

**Phase 1b: model.** Start an app's model agent as soon as all of that app's crawls have ended (a timed-out crawl
counts as ended here); later apps' crawls
keep going meanwhile (crawls take no recording slot). Give one sub-agent per app the brief in
`references/model-agent-brief.md`, with its app's Inventory lines from `.sia/crawls.md`. Hold at most 3
running; start the next as one returns. On a 429 "Too many active recording sessions", an agent waits the
`Retry-After` time and tries again. Each writes only `.sia/system-model-<app>.md`, with every id prefixed by the app
slug, and returns one line (path + counts). Its `INV` gives, per crawled role, `<modelled>/<inventory screens>`;
each pair must be equal: if not, run the brief again once, then list the missing screens as `[UNVERIFIED]` gaps.
Copy each role's modelled number into `.sia/crawls.md`. A row of `.sia/crawls.md` that is blocked, not allowed,
not available, not enabled or off for this app counts as not crawled from here on: no `get_ui_coverage`, `EL-` rows or health pass for
it, and the final message lists it as "not crawled: <reason>".

Then the product pass (the orchestrator, or one sub-agent) merges them into
`.sia/system-model.md`:
- if `.sia/system-model.md` already exists, match each element to one already there and keep its id and
  Coverage; add only new elements, never renumber;
- add the `HOF-` hand-offs and the `DATA-` test-data plan (every row starts with May write `no`);
- the merged check plan, with its Coverage cells, lives in `.sia/system-model.md`. From here on that file is the
  one source for rows and Coverage.

**Phase 1c: screen states (ShipItAnyway #115).** Only when `set_screen_state` is in your tool list and the app was
crawled. The model agents write SIA nothing, so the orchestrator does this:
1. For each row of an app's `## Screen states` table, `set_screen_state(projectId, screen, name, kind, modelStateId,
   url, marker, stubs, dataNeeded)` (no `setupTestId` yet: no `DATA-` account is cleared before the checkpoint).
2. For every crawled role of the app, `crawl_app(projectId, environmentId, identityId, stateId, mode: 'safe',
   allowPosts: [])` for each state that can be reached (a `url` or `stubs`), with the phase 1a rules for the 3-crawl
   limit, 409, 429 and waiting. A state with neither stays `missing` and is not crawled.
3. `list_screen_states` per crawled app and role; record its `summary` in that role's Note in `.sia/crawls.md` (`states: 6: 2 crawled, 4 missing`). Its
   state-only elements and `missing` states feed phase 2 (sia-system-model's two screen-state plan rows).

**Phase 2.** Apply the derivation table of sia-system-model to every element: no judgement calls, so nothing is
missed. That includes its positive and negative rule: check that every `CAP-`, form, `RULE-`, `ST-` transition and
`HOF-` has a positive row and a negative row (or a negative with `n/a: <why>`) before the checkpoint.

**Element rows:** for every app and login that was crawled, call `get_ui_coverage(projectId, environmentId,
identityId)` and add one row per `untested` element, mechanically: id = its `planRow` (`EL-…`), Element = screen +
name + `revealLabel`, Kind `positive`, the check touches it with its `selector`. Fold an `EL-` row into the check of an
existing row on the same screen when one already reaches it; never drop one. A row needs no check only through
`set_element_exclusion(elementId, reason)` with a reason a reviewer can judge (decorative, external link out of
scope, logout); its Coverage is then `excluded: <reason>`.

**Checklist rows:** for the same inventory, apply `sia-system-model/references/element-checklist.md`: every element
gets its type's cases as `ELM-` rows (planned or `n/a: <why>`), boundaries and formats as data cases, and its `EL-` row
folds into its positive `ELM-` row. A plan missing a checklist row is not ready for the checkpoint. Package the rows
per screen.

Then split into work packages:
- one app area (a group of screens a role works in) or one hand-off group, at most about 8 checks;
- flows go into packages of their own, after the packages of the apps they touch;
- checks that write data are packaged **assuming their `DATA-` account will be cleared**, in packages of their own
  per account, so the checkpoint answer can drop them cleanly.

**Phase 3.** Write `.sia/plan.md` (format in `references/coverage-report.md`) and show it. It holds the counts,
Conflicts and Req-only items, the `DATA-` table, suites and schedule, the work packages, and an alert channel
(optional). Ask in one message for: approval, which `DATA-` accounts may write, how each Conflict is to be
read, each crawl `hint` from `.sia/crawls.md` (whether those endpoints may be added as read-only `allowPosts` for a
later crawl; the answer goes in the final message's follow-ups), each `previous allowPosts` Note (whether to restore
them; like a `hint`, a "yes" is used on the next run, never by a crawl after the checkpoint: write
`restore allowPosts: <list>` in that row's Note of `.sia/crawls.md` and list it in the final message's follow-ups.
The next run passes that list as `allowPosts` for that role, and its diff is handled as a delta), and the alert channel **type (slack or telegram) and a name only**. Never ask for the webhook URL or bot
token in chat. Record the answers in `.sia/plan.md` and `.sia/system-model.md`, then:
- packages for accounts not cleared are dropped; their rows get Coverage `blocked: needs a writable test account`;
- packages whose environment lacks `allowDataChanges: true` (or has `isProduction: true`) are dropped even when
  cleared; their rows get Coverage `blocked: needs a write-enabled environment (ask a project admin)`;
- Conflict rows → expected result as the user decided; Req-only rows → built, expected to fail. Rows expected
  to fail are built with `create_test(..., preflight: 'advise')`, so the draft is saved even though a step does
  not resolve.

After this, do not ask again. A missing credential: mark the rows that need it `blocked: missing <VAR>`, keep
going, and name the variable in the final message. The user sets its value in the SIA web app (or in a private
secret prompt, if the host offers one); the value never passes through chat and the agent never receives it.

**Phase 4.** Fill one copy of `references/work-package-brief.md` per package, with rows from
`.sia/system-model.md`, and dispatch it. Hold at most 3 running; start the next as one returns. Write each result
line into the Coverage and SIA test id cells of `.sia/system-model.md`:
- `passed` → the test or flow id;
- `known bug` → a new `BUG-n` row in the Bugs table of `.sia/triage.md` (the one list of bugs until phase 7
  copies it into `.sia/coverage.md`), Coverage `known bug: BUG-n`;
- `blocked` → `blocked: <reason>` (a missing variable as `blocked: missing <VAR>`);
- `deleted` → `blocked: could not pass in 3 rounds: <reason>`.

A package that returns no line, or a malformed one, is run again once with the same brief.

**Suites (first part of phase 6), right after phase 4.** Per app, `create_suite(projectId, name, testIds)` for
the suites in the table, from the promoted checks:
- passed checks go into Smoke (P1 read-only), Regression (all read-only) or Lifecycle (writes data);
- known-bug checks (quarantined, not `[DRAFT]`) go **only** into "Known bugs (expected to fail)";
- never a `[DRAFT]`; skip a suite that would be empty (`create_suite` needs at least one check);
- reuse an existing suite with the same purpose (`update_suite`) instead of a duplicate.

**Flows cannot go in a suite or a schedule over MCP** (`create_suite` takes `testIds`, `create_schedule` takes a
`suiteId` or `testId`). Do not invent a tool. List the "<Product> Flows" suite and its nightly schedule in
`.sia/coverage.md` as a follow-up for the web app. Meanwhile run flows with `run_flow` (one per flow);
`trigger_product_run` runs the product's apps' checks, not flows.

**Phase 5.** Trigger each app's suites once with `trigger_run(environmentId, suiteId)`, **except** the "Known
bugs (expected to fail)" suite, and each flow with `run_flow`. Follow suite runs with `list_runs` and each flow
run with `get_run(runId)` (`run_flow` returns the `runId`). Checks whose Coverage is already `known bug: …` are
expected to fail: skip them, and so are the health suites (their failures are findings, read with `get_health`; see
Health pass). Give each **unexpected** failure (a check or a flow) to a debug sub-agent with: the
run id, the test or flow id, the plan row, and the rules "fix it from the run evidence (sia-mcp-run-debugging),
never by guessing; do not start sub-agents; return one line":

```
CHK-id or FLW-id | testId or flowId | runId | fixed: <new passing runId> | known bug: <one line> | environment: <why>
```

(one of the three outcomes per line). Map it: `fixed` → Coverage stays the test or flow id; `known bug` → reuse
the row's existing `BUG-n` if it has one (never add a duplicate), else a new `BUG-n` as in phase 4; set
`quarantined: true` (the known-bug end state), move it to "Known bugs (expected to fail)" only; `environment` →
Coverage `blocked: environment: <why>`.

**Health pass (phase 5).** For every app and login that was crawled, call `generate_health_checks(projectId,
environmentId, identityId)`. It needs health checks on in Admin settings → MCP & plugin; "not enabled" means skip the pass
for every app and say so in the final message. "Off for this app" skips only that app (someone with `plugin:manage`
can turn it on in the app's Settings → MCP & plugin, and the final message says so); the other apps still get their
pass. Pass `includeDataCycles: true` only for a login whose `DATA-` account was cleared for
writing at the checkpoint. The drafts it makes stay quarantined and run only on a write-enabled environment.
Results of this pass go to `.sia/triage.md` (the phase-5 working file): bugs in its Bugs table, everything else in its
`## Health follow-ups` section, which phase 7 copies into `.sia/coverage.md`.
- Run the answer's `suiteId` once with `trigger_run`, wait for it with `list_runs`, then call `get_health` with the
  same scope.
- **A failing health check is never sent to a debug sub-agent.** Its failures are its findings: read them only through
  `get_health`. A generated check is read-only, so it never gets the known-bug end state (no quarantine, no move to
  "Known bugs"); its bugs live only as `BUG-n` rows.
- Each finding is one bug: add a `BUG-n` row to the Bugs table of `.sia/triage.md` with What the user sees = its
  `bug.title`, Check = `<health testId> · <element>`, and the run. Before adding one, look for a row with the same
  `bug.title` and health testId: reuse it; never add a duplicate.
- A finding that is browser or third-party noise, not the app (a ResizeObserver warning, an analytics script's
  error), is not a bug: add it with `set_health_ignore(projectId, match, applies, note)`. Never ignore an error of the
  app itself. A rule applies from the next run: after adding rules, run the health suite once more and call
  `get_health` again, so the counts in the final message leave the noise out.
- In `## Health follow-ups`: every refused data cycle as `blocked: <resource>: <reason>`, and every `dataLeftInApp`
  line (a check that creates data and never deletes it; it covers the whole app) as `leaves data: <check> → <resource>`.
- An element a health step reached counts as health-checked in `get_ui_coverage`. The health pass does not replace
  the `CHK-` rows: a health check proves an element does not break, not that it does the right thing.

**Phase 6, after the rerun.** `create_schedule` per suite (cron in the user's timezone, at least 30 minutes
apart; nightly for Smoke and Regression, none for on-demand suites). Each `Health checks · <env> · <role>` suite is
read-only (safe mode blocks every write), so it is scheduled nightly too. Alert channel: `create_channel` needs the
webhook URL or bot token, so create it only if the host offers a secret-entry mechanism that hands the value to
the tool without it appearing in chat. Otherwise list it as a web-app follow-up with the type and name the user
gave. Missing permission (`schedules:edit`, `alerts:edit`): say it once, list it as a follow-up, continue.

**Phase 7.** Call `get_ui_coverage` again for every crawled app and login (checks count after their passing runs,
not while they are drafts). Write `.sia/coverage.md` (`references/coverage-report.md`) from `.sia/system-model.md`,
those results, the Bugs table and the `## Health follow-ups` section of `.sia/triage.md`. If any Coverage cell is empty or any `get_ui_coverage` answer
has `done: false`, the pipeline is not done: new untested elements become `EL-` rows (phase 2 rule) built in one
more package, or get an exclusion with a reason; then call `get_ui_coverage` once more. That is the only extra
round: whatever is still untested after it goes in the final message as follow-ups (`EL-… : untested`), and the
pipeline ends there instead of looping. An untested element whose only check is a known bug, blocked or manual
(its `pending` list in `get_ui_coverage`, or its row's Coverage) gets no new check: list it in `.sia/coverage.md` as
`EL-… : pending CHK-n (known bug / blocked / manual)`; it does not block done. Then do the Screen states pass below
(when `list_screen_states` is in your tool list), then send the final message.

## Screen states (ShipItAnyway #115)

When `list_screen_states` is in your tool list, call it after the phase 7 coverage call for every crawled app and
login (same `environmentId` and `identityId`), and write its `lines` into `.sia/coverage.md` under **Screen states**
(`references/coverage-report.md`).
- Each `missing` state is a plan row: `DATA-` setup when its `needs` can be met on an environment with
  `allowDataChanges: true` and a cleared `DATA-` account (the user's OK at the checkpoint: the setup check writes).
  Then `set_screen_state` with the setup check's `setupTestId`, `crawl_app` with its `stateId` (the crawl itself
  stays `mode: 'safe'`; only the setup check writes) and `list_screen_states` again. Otherwise Coverage
  `blocked: needs data in state <name>` with its reason.
- Each `crawled` state with untested elements: `get_ui_coverage(..., stateId)` gives the `EL-` rows (phase 7 rule).
- Expected-absent controls are not gaps: they back the forbidden-transition negative rows.
- Done needs every state `covered`, or listed with its reason (`blocked: needs data in state <name>`, or a
  follow-up); a state with no row in `.sia/coverage.md` means not done. Without the tool, say so in the final message.

## Done rule

`.sia/coverage.md` has no empty Coverage cell, every `CAP-`, form, `RULE-`, `ST-` transition and `HOF-`
has both a positive and a negative row (or a negative with `n/a: <why>`), every crawled element has all its checklist
(`ELM-`) rows, **and** `get_ui_coverage` reports
`untested: 0` (`done: true`) for every crawled app and login: each element has a check, a health check or an
exclusion with a reason. Two kinds of untested element do not block done: one listed as `EL-… : pending CHK-n
(known bug / blocked / manual)` (its check exists but cannot pass yet), and one still untested after the single
extra round of phase 7 (a follow-up). With screen states, done also needs every state in the Screen states section
(see above). For an app or role that was not crawled (phase 1a), the element clause does not apply; say so in the final
message. The final message gives:
- counts (model items, checks and flows split positive / negative, suites, schedules),
- coverage % = covered ÷ all items that are not `n/a` or `excluded` (covered = a test or flow id that passed, or `known bug: …`; a `manual: awaiting person run` row fills its
  Coverage cell with the check id but is not covered until a person has passed it, and is listed as a follow-up),
- element coverage per app and login (`<tested>/<total> tested, <excluded> excluded, <pending> pending, <untested>
  untested`) from `get_ui_coverage`; pending (known bug / blocked / manual) is counted apart from untested, and the
  untested ones are listed as follow-ups,
- bugs found (id, check, one line each),
- blocked items (with reason), naming every missing variable,
- follow-ups for the web app (the flows suite and schedule, the alert channel if not created),
- `[UNVERIFIED]` questions.

Keep it short; the detail is in `.sia/coverage.md`.
