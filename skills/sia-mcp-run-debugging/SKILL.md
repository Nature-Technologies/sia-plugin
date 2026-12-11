---
name: sia-mcp-run-debugging
description: Use when a ShipItAnyway run failed, errored, timed out, is stuck (PENDING, RUNNING, SUSPENDED), is slow, or is flaky — reading get_run evidence, decoding step errors, downloading screenshots and Playwright traces, reproducing in a live recording, healing selectors, and deciding between fixing the check, the site, or the environment. Also use for "why did this run fail", "this check is flaky", "the nightly suite is red", and for failed API test runs (get_run_exchanges: requests, responses, expected vs actual). Tools are named mcp__shipitanyway__* or mcp__plugin_sia_shipitanyway__* depending on the harness. For writing new checks, use sia-mcp-website-testing.
---

# Debugging ShipItAnyway runs over MCP

Work from evidence, cheapest first. Don't edit a check until you can say *which step* failed, *what the page
showed* at that moment, and *why*.

References:
- `references/error-catalog.md`: error messages → cause → fix.
- `references/artifacts.md`: downloading screenshots and traces and reading them.
- `scripts/trace-summary.mjs`: summarises an unzipped trace (failed requests, console errors, failed and slow
  Playwright calls). Needs Node 18+.

## 1. Triage the set

- `list_runs(projectId, since, status="FAILED")` (then `ERROR`, `CANCELLED`) to see what is red. For a suite or
  batch, `get_run_batch(batchId)`.
- Group failures: **same step, same error across many checks** → shared cause (login, environment, site down,
  rate limit). **One check** → that check or that page. Debug one representative run per group.

## 2. Read the run: `get_run(runId)`

| Field | What it tells you |
|---|---|
| `status`, `error` | Final outcome and the run-level message |
| `stepResults[]` | Per step: `index`, `action`, `target`, `status`, `durationMs`, `error`, `screenshot` (signed) |
| `currentStep`, `totalSteps` | How far the run got (useful while RUNNING) |
| `healedSteps[]` | Steps whose recorded selector failed but a healed one worked: the check is drifting |
| `attempt`, `maxAttempts`, `previousAttempts[]` | Retries and the evidence of each earlier attempt |
| `identity`, `identityLoginRunId` | Which saved login was used and the login run behind it: if the login failed, debug **that** run |
| `currentWait` | For SUSPENDED: wait kind, signal name, step, resume/expiry times |
| `stepsChanged` | The check was edited after this run; `test.steps` shows the *current* steps, not the ones that ran |
| `cancelledBy`, `timedOut`, `activeMs`, `suspendedMs` | Who cancelled it; whether it hit the time limit |
| `trace` | `{available, downloadUrl, viewerUrl}` or `{available:false, reason}`; `traceSegments` for resumed runs |
| `environment` | The environment used: `variableKeys` only, never values |
| `viewport` | Screen size of this run `{name,label,width,height,isMobile}`; null = base without a device. A check with extra sizes has one run per size per data case: compare runs with the same `dataCaseName` |
| `dataCaseName`, `dataCaseVariables`, `batchId` | The data case used (secrets masked) and its batch |

The first failed entry in `stepResults` is the one to explain. Steps after it never ran.

## 3. Classify

1. **Look up the message** in `references/error-catalog.md`.
2. **Look at the failing step's screenshot** (`…_failed.png`). Most "selector not found" errors are explained
   by the page: a different page, an error banner, a cookie/consent modal, a spinner, a validation message.
3. **Decide which bucket**:
   - **Check bug**: wrong or ambiguous selector, missing wait, wrong expected value, stale after a redesign.
   - **Site bug**: the page really misbehaves (error toast, 500 in the trace, wrong data). This is the finding;
     report it, don't paper over it in the check.
   - **Environment/data**: wrong `BASE_URL`, missing variable, expired credentials, leftover data from an
     earlier failed run, a locked account.
   - **Screen-size difference**: the error ends `(at <viewport label>)`, e.g. `(at iPhone 15 · 393×852)` (the run's screen size). If the
     check's other sizes passed (`get_run` → `viewport` on each run of the batch), it is usually a layout difference (hidden menu, hamburger, collapsed table), not a broken selector. See below.
   - **Platform/load**: rate limits (429 on login), pool saturation (long PENDING), worker stall. Rerun alone
     before changing anything.
4. When the screenshot isn't enough, **open the trace** (`references/artifacts.md`): network status per
   request and the Playwright call that stalled.

## 4. Reproduce live

```
start_recording(projectId, url="{{BASE_URL}}/<failing page>", environmentId)
… log in by typing {{VAR}} values, or navigate as the identity would …
observe()                                  # real roles/names on the page right now
click / assert with the candidate selector # does it resolve to exactly one element?
finish_recording()                         # discard: nothing is saved unless you call save_test
```

## 5. Fix, then prove it

- Edit with `update_test(testId, ops=[…])` using indices from `get_test` (re-read after `stepsChanged`).
- Healed selector (`healedSteps[]` is non-empty): if the healed selector targets the right element,
  `accept_healed_selector(runId, stepIndex)` writes it back (`stepIndex` = `healedSteps[].index`); otherwise fix the
  step yourself. A passing run with healed steps is a warning: the next redesign may break it.
- Identity problems: fix the login check or probe, then `invalidate_identity(identityId)`.
- Leftover data from a failed create/delete check: delete it before rerunning.
- **Rerun** with `trigger_run` and confirm PASSED. For a flake, run it 3× and require 3/3.

## API runs

An API test (`engine: API` in `list_tests`) has no browser, screenshot or trace. Its evidence:
- `get_run(runId)`: the run status, `error` ("Request 3 (POST /orders): …") and per request its status and each
  assertion with what it expected and what it got.
- `get_run_exchanges(runId, attempt?)`: every request and response (masked; bodies cut at the stored size and marked
  `truncated`), timings, and each request's `title` and `expectedResult`. Cleanup requests have `phase: "cleanup"`.
  After retention it answers `{expired: true, message}`: the bodies are gone, the assertion results in `get_run` stay.
  Rerun for fresh evidence.

Read the first failed request, then compare its `expectedResult` and assertions with the response:

| Bucket | Signs | Fix |
|---|---|---|
| Test bug | The response is right per the spec or the expected result, the assertion is wrong (a stale value, a wrong JSON path, an exact match on a generated id or a timestamp); `{{X}} is not set.` | Fix the assertion or the variable with `update_test`. Never loosen an assertion only to make it pass |
| API bug | The response contradicts the spec or the test's `expectedResult` (wrong status, missing field, 500) | Leave the test failing, quarantine it if it blocks a suite, and report it with the exchange (request, expected, actual) |
| Environment | Network refusal, timeout, TLS error, 401 from an expired `{{API_TOKEN}}`, a protected-environment refusal | Fix the environment (variables, flags via a project admin), not the test |

A run that passed can still hide a mismatch: when a response disagrees with its `expectedResult`, the assertions miss
something. Add the assertion, or report the API bug. Error messages: `references/error-catalog.md`, "API tests".

## Failed at one screen size

If a message ends `(at <viewport label>)` and the other sizes passed, don't weaken the selector. Reproduce at that
size: `start_recording(..., viewport=<that size>)`, `observe`, find what the layout does differently. Every size runs the
same steps, so if the steps must differ there (open the hamburger first; assert the card, not the table row), move
a preset size to its own check with that `device` and drop it from `extraViewports`. A custom size cannot be a
check's `device`: keep it as an extra and make the steps work there, or use the nearest preset. Filter with
`list_runs(viewport=<name>)`; `Default` means runs at the default browser size.

## Flaky checks

Flaky = passes and fails on the same code. Common causes, in order:
1. Asserting before the page settles → add `waitForURL` / `waitForSelector`, or an assertion `timeout`.
2. Ambiguous selector that sometimes matches 2 elements → `exact: true`, a narrower CSS scope, or `nth`.
3. Shared test data between parallel runs → `{{RUN_ID}}` in names; one identity per role, never logged out.
4. Rate limits and pool contention when many checks start together → stagger schedules; compare with a lone rerun.
5. Retries hiding the problem: `previousAttempts` shows the failures a passing run absorbed.

While fixing, `update_test quarantined: true` keeps the check running without failing suites/CI/alerts. Remove
quarantine once it passes 3/3.

## Stuck runs

| Status | Meaning | Action |
|---|---|---|
| PENDING for long | Waiting for a worker slot (pool is small, default 3) | `list_runs status=RUNNING` to see what holds the pool; cancel stray runs |
| RUNNING too long | A step is waiting on its timeout, or the run is long | `get_run` → `currentStep`; `cancel_run` stops it before the next step |
| SUSPENDED | Waiting on `durableWait` or `waitForSignal` | `currentWait`; `resume_run(runId, signal, data)` or `cancel_run` |
| SUSPENDED at a `manual` step | A HYBRID check is waiting for a person | `list_manual_tasks` / `get_manual_task` (read-only). Only a person completes it in the web app. `resume_run` never completes it (refused without a signal; a signal is only stored) — don't use it. `cancel_run` ends it |

## Report

For each failure: run id, failing step (index + action + target), bucket (check / site / environment /
platform), evidence (screenshot or trace line), the fix applied, and the passing rerun id. Never paste secrets,
resume URLs or signed artifact URLs into the report.
