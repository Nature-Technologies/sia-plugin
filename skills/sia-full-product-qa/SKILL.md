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

References (the two phase files are required reading, as the phases below say; the rest when needed):
- `references/phases-triage-to-checkpoint.md` and `references/phases-build-to-report.md`: how to run each phase.
- `references/model-agent-brief.md`: the exact brief for each per-app model sub-agent (phase 1), and its return line.
  Phase 1 starts with the crawl (phase 1a); the brief hands each agent its app's inventory.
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

0. **Orient and triage.** First read `references/phases-triage-to-checkpoint.md` (phases 0–3).
   - Run `list_products`, `list_projects`, suites, flows, `list_runs` for the last 30 days, and
     `find_missing_text`.
   - Rerun stale **read-only** suites once. Suites that write data wait: they run only after the checkpoint
     clears their `DATA-` accounts.
   - Sort each failing or flaky check into one of: fix the check, a known bug, or broken by environment.
   - Output: `.sia/triage.md`.
1. **Crawl, then model.** Detail and delta mode: `references/phases-triage-to-checkpoint.md`.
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
4. **Build.** First read `references/phases-build-to-report.md` (phases 4–7).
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

**The detail of every phase is in two reference files. Read the file before you start its first phase, and read
it whole: this page is only the summary, and a phase run from the summary alone misses rules.**
- `references/phases-triage-to-checkpoint.md`: phases 0–3, delta mode (#117), the crawl (1a), the model (1b),
  screen states (1c), the plan and the checkpoint.
- `references/phases-build-to-report.md`: phases 4–7, the suites step, flows, the debug and health passes,
  schedules and alerts, the coverage report, and the screen-states pass after phase 7.

## Done rule

`.sia/coverage.md` has no empty Coverage cell, every `CAP-`, form, `RULE-`, `ST-` transition and `HOF-`
has both a positive and a negative row (or a negative with `n/a: <why>`), every crawled element has all its checklist
(`ELM-`) rows, **and** `get_ui_coverage` reports
`untested: 0` (`done: true`) for every crawled app and login: each element has a check, a health check or an
exclusion with a reason. Two kinds of untested element do not block done: one listed as `EL-… : pending CHK-n
(known bug / blocked / manual)` (its check exists but cannot pass yet), and one still untested after the single
extra round of phase 7 (a follow-up). With screen states, done also needs every state in the Screen states section
(Screen states in `references/phases-build-to-report.md`). For an app or role that was not crawled (phase 1a), the element clause does not apply; say so in the final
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
