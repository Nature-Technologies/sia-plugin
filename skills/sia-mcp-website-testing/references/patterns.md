# Recipes

## Saved login (identity)

Log in once per role, reuse the session in every check.

1. Environment variables: `EDITOR_USERNAME`, `EDITOR_PASSWORD` (set with `set_environment_variables`).
2. Record a login check: `goto {{BASE_URL}}/login` → `fill` username/password with `{{EDITOR_…}}` →
   `click` sign in → `waitForURL` the landing page → `assertVisible` something only a signed-in user sees.
   Save as `login – editor`.
3. `create_identity(projectId, name="editor", loginTestId, ttlMinutes=240,
   probeUrl="https://app.example.com/account", probeSelector="page.getByRole('heading', { name: 'Account' })")`.
   The probe confirms a cached session still works; it uses the same selector grammar as steps. `probeUrl` is a
   literal URL, not `{{VAR}}`.
4. `update_test(testId, identityId=…)` on each check that should run as editor, and delete their login steps
   (`ops: [{op:'delete', index:…}]`). The check now starts already signed in at its first `goto`.
5. After changing the login check or the probe: `invalidate_identity(identityId)`.

A check that **logs out** must not use an identity: server-side logout revokes the shared cached session for
every other check. Give it its own login steps.

## Role matrix (access control)

One identity per role (owner, editor, viewer, outsider). For each protected page or action, write a pair:
- allowed role: the action works (`assertVisible` the result).
- denied role: the control is absent (`assertHidden`) **or** the page shows the no-access state. Don't stop at
  "button hidden": also try the direct URL as the denied role, which catches UI-only gating.

Run the same check with a different role without copying it: `trigger_run(…, testId, identityId=<viewer>)`.

## Create, verify, clean up

```
goto        {{BASE_URL}}/items/new
fill        page.getByLabel('Name')                     item-{{RUN_ID}}
click       page.getByRole('button', { name: 'Create' })
assertVisible page.getByText('item-{{RUN_ID}}')
click       page.locator('tr:has-text("item-{{RUN_ID}}") >> button:has-text("Delete")')
click       page.getByRole('button', { name: 'Confirm' })
assertHidden page.getByText('item-{{RUN_ID}}')
```

- `{{RUN_ID}}` makes reruns and parallel runs never collide.
- `retryCount: 0`: a retry replays every step, including the create.
- If it fails midway, the object is left behind: find and delete leftovers after failures.

## Data-driven cases

One check, many inputs:
```
set_test_data_case(testId, name="short", variables={ "QUERY": "ab" })
set_test_data_case(testId, name="unicode", variables={ "QUERY": "naïve café" })
set_test_data_case(testId, name="admin", variables={ "USER": "…", "PASS": "…" }, secretKeys=["PASS"])
```
Steps use `{{QUERY}}`. Case variables override environment variables of the same name. Runs that cover several
cases are grouped in a batch: `get_run_batch(batchId)`.

## Email, OTP or external callback (signals)

```
… click "Send code"
waitForSignal  value="otp"  options.within="15m"
fill           page.getByLabel('Code')   {{signal.code}}
```
1. The run suspends: `get_run` shows `status: SUSPENDED` and `currentWait`.
2. Get the code from wherever it arrives, then `resume_run(runId, signal="otp", data={ "code": "123456" })`.
3. For an external system that should resume the run itself, put `{{RESUME_URL}}` in a step that sends it out
   (e.g. a webhook URL field), or hand it over with `get_resume_url`. The URL is a credential.

A signal with the wrong name is buffered, not delivered. A check cannot start with a wait. After resuming, the
run continues in a fresh browser on the same page: unsaved form input is lost.

## Waiting for time

`durableWait value="2h"` suspends the run (no worker slot held) and resumes it later; use it for expiry,
reminder and scheduled-job flows. `resume_run(runId)` without a signal ends the wait now (useful while authoring).

## CI correlation

After a deploy: `trigger_run(environmentId, suiteId, ci={ repo:"org/app", sha:"<deployed sha>", ref:"main",
prNumber: 42, runUrl:"<CI job URL>" })`. Suite runs then post a GitHub commit status when the project has a
GitHub token.

## Nightly regression

1. Tag the stable checks into a suite (`create_suite`).
2. `create_schedule(projectId, "nightly", cron="0 2 * * *", timezone="Asia/Kolkata", suiteId, environmentId)`.
3. `create_channel(… type="slack", config={webhookUrl}, onFailed=true, onRecovered=true)`.
4. Stagger suites that log in by ≥ 30 min; keep side-effect checks with `retryCount: 0`.
