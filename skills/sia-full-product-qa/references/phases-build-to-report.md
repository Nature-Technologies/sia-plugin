# Phases 4–7: build, suites, run, health, schedules, report

Part of the skill sia-full-product-qa: how to run phases 4 to 7 and the screen-states pass. The rules, the phase list and the done rule
are in its `SKILL.md`; they apply here too. `references/` below means this skill's `references/` folder.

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
`EL-… : pending CHK-n (known bug / blocked / manual)`; it does not block done. Then do the Screen states pass (end of this file)
(when `list_screen_states` is in your tool list), then send the final message.

## Screen states (ShipItAnyway #115), after phase 7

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
