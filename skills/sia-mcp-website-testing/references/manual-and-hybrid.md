# Manual and hybrid checks, and describing checks for people

A check is a list of steps. Some steps can be done by a person instead of the browser. The server sets the
check's **type** from its steps; you never set it yourself (`update_test mode` is accepted and ignored):

| Steps in the check | Type | How it runs |
|---|---|---|
| No `manual` step | AUTOMATED | The worker runs every step |
| Only `manual` steps | MANUAL | Only a person, in the web app ("Run manually"). `trigger_run` is refused: "Manual tests have no automated steps; run it manually" |
| A mix | HYBRID | Automated run: the worker runs the automated steps and **pauses at each manual step** until a person completes it in the web app (Manual tasks). Needs the server's `MANUAL_STEPS_ENABLED` on, and step 1 must not be manual. Otherwise run it manually |

A person can run **any** check manually in the web app; automated steps are then shown by their title.
`list_tests` and `get_test` return the type as `mode`.

## When a step must be manual

Make a step `manual` only when the browser cannot do it or judge it reliably:

- A captcha, a one-time code from a phone, or anything needing a real device.
- A real payment, a signature, or anything with a cost or legal effect outside a sandbox.
- A judgement: "the chart looks right", "the PDF is readable", "the email reads well".
- An outside system with no signal or webhook. If the system can call back, prefer `waitForSignal`
  (see `patterns.md`), which keeps the check fully automated.

If the browser can do it, keep it automated. Never turn a step manual only because its selector is hard.

## Step fields for people

Every step may carry plain-language fields. They are for people: the worker ignores them.

| Field | Max | Use |
|---|---|---|
| `title` | 200 | Short name of the step: verb + thing ("Pay with the test card"). **Required on every step you write**, manual or not |
| `description` | 2000 | What the person does or checks |
| `expectedResult` | 2000 | What they should see when the step passes |

A `manual` step has no `selector`, `value`, `expected`, `frame` or `options` (saving refuses them). It may carry
`manual` settings, used only when an automated HYBRID run pauses there:

| `manual` field | Meaning |
|---|---|
| `whenUnattended` | What the run does when it reaches the step: `wait` (default) pauses for a person; `skip` marks the step skipped at once and goes on (later `{{manual.<key>}}` stay unresolved); `fail` fails the run at once, with no retry. A login (identity) run always fails here |
| `within` | Only with `wait`: how long the run waits for a person, `1m`..`7d` (default `24h`). When it runs out the run fails |
| `inputs` | Up to 10 values the person enters (`key`, `label`, `secret?`, `required?`); later steps use them as `{{manual.<key>}}`. Secret ones are masked and scrubbed |
| `allowAttachments` | The person may attach files (screenshots, documents) as evidence |
| `notifyUserIds` | Only these users (and platform admins) may do the step; must be project members |

The check itself has a `goal` (≤ 2000): what it proves, and a `description` (≤ 2000): what it does. Both are
required by `save_test` and written by you every time; `update_test` takes both, and fills them when empty.
Manual steps follow the same rules as every other step (title, description, no invented text), plus
`expectedResult`.

## How to build one

There is no tool that creates a check without a recording. Record first, then edit:

1. `start_recording(projectId, url, environmentId)` and do the automated part as usual (`observe` first).
2. `validate_test`, then `save_test(name, goal, description, environmentId)`.
3. `get_test(testId)` to read the step indices.
4. `update_test(testId, ops=[...])` to insert manual steps and add `title` / `description` /
   `expectedResult` to steps. Each op's index refers to the list after the previous op.
5. `get_test` again: check the steps and the `mode` the server derived.

For a **MANUAL** check (only manual steps): record just the start page, save, insert the manual steps,
then `delete` the recorded `goto` so no automated step is left. The check keeps its URL.

Example `ops` turning a recorded checkout into a HYBRID check that pauses for the payment:

```json
[
  { "op": "insert", "index": 4, "step": {
      "action": "manual",
      "title": "Pay with the test card on the bank page",
      "description": "In the bank window, enter the test card [UNVERIFIED: where testers get it] and confirm.",
      "expectedResult": "The bank page closes and the shop shows \"Payment received\".",
      "manual": { "within": "2h", "whenUnattended": "fail", "allowAttachments": true } } },
  { "op": "replace", "index": 5, "step": {
      "action": "assertText", "selector": "page.getByRole('status')", "expected": "Payment received",
      "title": "Shop confirms the payment",
      "expectedResult": "A status message says \"Payment received\"." } }
]
```

Step 5 already existed (it was recorded as `assertText`); the `replace` keeps its selector and expected text and
only adds the people fields. Copy the existing step from `get_test` before replacing it, so nothing is lost.

## No made-up content

Descriptions are read by testers who trust them. Everything you write must come from something you saw:

- **Selectors** come from an `observe` snapshot or a recorded step. Never guess one.
- **`expected` and `expectedResult`** quote text you saw on the page (in a snapshot) or in a document the user
  gave you. Quote it exactly, in quotation marks. Never write a message the app might show.
- **Rules** ("Name is required", "at most 25 characters") come from a page you observed, a document, or the
  app's source code. Name the source in the step `description`, e.g. `(source: docs/dealers.md#validation)` or
  `(source: observed on /dealers/new)`.
- **Unknown? Say so.** If you could not see or read it, write `[UNVERIFIED]` in the `description` and list it
  in your report as a question. Never fill the gap with a likely answer.
- **Cannot say what a step is for?** Leave its title or description blank and list it in your report; do not
  guess. The save returns `warnings` for such steps: that is expected, report them.
- **Cannot automate it reliably?** Make it a manual step with the observed facts, not an automated step with a
  guessed selector.
- Before saving, `validate_test` must show every automated step `ok` (manual steps are skipped by validation).
  Fix or remove what fails; do not save a check you know is broken.
- After saving, `get_test` and compare: every step you meant to add is there, and nothing you did not mean to
  write. Report the check id, its `mode`, and any `[UNVERIFIED]` items.

## Runs that wait for a person

- `list_manual_tasks(projectId?)` and `get_manual_task(runId, stepIndex)` show steps that automated runs are
  paused at (title, inputs asked for, deadline). They are **read-only**: a person completes, fails or blocks a
  step in the web app; agents cannot. `resume_run` never completes a manual step: without a signal it is refused,
  and a signal is only stored for a later `waitForSignal` step while the manual step keeps waiting. Do not use
  `resume_run` on a run paused at a manual step; `cancel_run` ends it.
- A paused run shows as `SUSPENDED` in `list_runs`.
- After a run, `get_run` shows who ran it (`executionMode` AUTOMATED or MANUAL, `executedByEmail`) and the
  person's `review` (APPROVED, REJECTED or IN_PROGRESS, with notes per step). Report these as they are; a review
  never changes the run status, and agents cannot write one.
- Suites, schedules and CI skip MANUAL checks; they run HYBRID checks only while `MANUAL_STEPS_ENABLED` is on.
