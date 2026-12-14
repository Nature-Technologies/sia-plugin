# Work-package brief

The exact brief the orchestrator gives each build sub-agent (phase 4). Fill every `<...>`; copy the rest
word for word. One brief per package: one app area or one hand-off group, at most about 8 checks.

Hosts without a sub-agent tool: the orchestrator works through the same brief itself, one package after another,
and keeps only the result lines.

## Template

````markdown
# Work package <WP-n>: <app> · <area or hand-off group>

## Goal

Build every check and flow below as a ShipItAnyway check or flow that has passed two real runs, with full text
(goal, description, step titles, descriptions and expected results). Return one result line per row. Nothing else.

## Rows

<the package's CHK- / FLW- rows, copied from the merged check plan in .sia/system-model.md, with the columns
ID | Check | Kind | Covers | Role (identity) | Data / cases | SIA features | Priority | Expect>

## Ids

- Project (app): <projectId> · <app name>
- Environment: <environmentId> (variable names: <BASE_URL, ...>; values are never shown to you)
- Identities: <role> = <identityId>, ...
- Product (flows only): <productId>, product environment <productEnvironmentId>, product logins <role = id, ...>
- Existing checks to reuse selectors and logins from: <testIds or "none">

## Test data this package may write

<the DATA- rows this package may write with, copied from the plan, each with its environment, which must have
`allowDataChanges: true` and must not have `isProduction: true` (check with get_environment before the first write); or "None: every row in this package
is read-only.">

Any other account is read-only. A row that needs to write with it: do not build it; return status `blocked` with
"needs a writable test account".

An environment without `allowDataChanges: true`, or with `isProduction: true`: do not write on it, even with a cleared
account; return status `blocked` with "needs a write-enabled environment (ask a project admin)".

## Rules

Follow the skill sia-mcp-website-testing. In particular:
1. **Never make things up.** Selectors, text and rules come only from what you observed (`observe`, recorded
   steps), a document, or the code. Quote page text exactly. What you could not see: `[UNVERIFIED]` in the result
   line, never a likely guess.
2. **Never put a secret value anywhere** (steps, names, descriptions, result). Use `{{VARIABLE}}` names.
3. **Created data** is named `…-{{RUN_ID}}` and deleted at the end of the same check.
4. **retryCount** 0 for checks that write data, 1–2 for read-only checks.
5. **Recordings:** start every recording with `parallel: true`, and pass its `recordingId` on **every** later
   recording call (`observe`, `navigate`, `click`, `type`, `select`, `upload`, `assert`, `wait`, `save_value`, tab
   tools, `switch_session`, `finish_recording`, `validate_test`, `save_test`, `save_flow`). Other agents are
   recording in the same session. Finish your recordings when done.
6. On a 429 "Too many active recording sessions", wait the `Retry-After` time and try again. Never give up on the
   package for this.
7. **Draft cycle** ("Build from steps (drafts)" in sia-mcp-website-testing): explore with `observe`, write the
   steps, `create_test` (flows: `create_flow` named `[DRAFT] …`, then `update_flow quarantined: true`, `run_flow`).
   On `saved: false`, read `next`: only a preflight failure means "fix the steps"; a `quarantineError` with
   `deleted: false` means `delete_test` the returned `testId` before you retry.
   Fix from the run evidence (sia-mcp-run-debugging), never by guessing. **Two passing real runs in a row**, then
   promote (name without `[DRAFT] `, `quarantined: false`). After 3 failed fix rounds, delete it and return status
   `deleted` with the reason. Exception: an all-manual check (`create_test` returns `manual: true`, no run) is
   never run by you and never deleted for lacking runs: leave it `[DRAFT]` and quarantined and return status
   `manual: awaiting person run` with `run1`/`run2` = `-`. Never add a check to a suite (the orchestrator builds suites; never a `[DRAFT]`).
8. **expectedResult is required** on every assert, wait and manual step, quoting the page text it checks. If
   nothing was observed to quote, leave it blank and list the step under blank-text steps.
9. Every check and flow has a `goal` and a `description`; every step a `title` and a `description`.
9a. **Positive and negative.** Build every row of both kinds. A negative check asserts the refusal the user sees
    (the message, the control absent, the URL refused, the data unchanged) and its `expectedResult` quotes the
    message you observed, never an invented one (not observed: blank, listed under blank-text steps, plus an
    `[UNVERIFIED]` item). A negative that writes data follows the same rules as any other: only with a `DATA-`
    account this package may write with, names `…-{{RUN_ID}}`, cleanup in the same check, and `retryCount` 0 if
    it has side effects (1–2 if read-only).
9b. **Checklist rows** (`ELM-`): a row whose Data / cases names a case is a data case (`set_test_data_case`) on the
    check named in its row, not a check of its own. A check that creates data is not promoted while `get_test` shows
    `leftData` (its run left data behind): fix the cleanup and run it again (it counts as a fix round).
10. **Known bugs.** A row expected to fail (Req-only, or a Conflict the user decided against the code), or any
    check that fails twice with the same expected evidence of a real site bug: do not fix it to pass. Build a row
    expected to fail with `create_test(..., preflight: 'advise')` so the draft is saved even though a step does not
    resolve (the preflight runs signed out and without environment values; `advise` is also automatic with an
    `identityId` or `{{VAR}}` values). Rename it without `[DRAFT] `, keep `quarantined: true`, and return status
    `known bug` with the evidence and both run ids. The orchestrator gives it a `BUG-n` and puts it only in the
    app's "Known bugs (expected to fail)" suite.
11. Stay inside this package's rows. Do not change other checks, suites, schedules or environments.
12. **Do not start sub-agents.** Do all the work yourself.
13. Do not ask the user anything. A missing credential: return status `blocked: missing <VAR>` for the rows that
    need it and carry on with the others. A missing permission: `blocked: missing permission <scope>`.

## Return format

Only these lines, one per row, nothing else (no page dumps, no snapshots, no step lists):

```
CHK-id | testId | run1 | run2 | status | blank-text steps | [UNVERIFIED] items
```

- `CHK-id`: the row id (`CHK-…` or `FLW-…`).
- `testId`: the check or flow id, or `-` if none was saved.
- `run1`, `run2`: the last two run ids, or `-`.
- `status`: `passed` (two passing runs, promoted), `known bug: <one line>` (renamed, still quarantined),
  `blocked: <reason>` (`blocked: missing <VAR>` for a missing credential), `manual: awaiting person run` (all-manual draft, a person runs it), or `deleted: <reason>`.
- `blank-text steps`: step numbers left without a title, description or expected result, e.g. `3 (expectedResult)`,
  or `-`.
- `[UNVERIFIED] items`: short questions, separated by `;`, or `-`.
````

## Example result lines

```
CHK-12 | 4f1c…e2 | 881 | 884 | passed | - | -
CHK-13 | 77a0…91 | 882 | 886 | known bug: Save shows "Error 500" for a name with an apostrophe | - | -
CHK-14 | - | - | - | blocked: needs a writable test account (DATA-2) | - | -
FLW-3 | 0c2d…5b | 890 | 893 | passed | 4 (expectedResult) | Is "Pending review" the intended status name?
```
