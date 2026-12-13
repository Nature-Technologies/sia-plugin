---
name: sia-mcp-website-testing
description: Use when testing a real website with the ShipItAnyway MCP (tools such as list_projects, start_recording, save_test, update_test, trigger_run; named mcp__shipitanyway__* or mcp__plugin_sia_shipitanyway__* depending on the harness) — exploring a site, authoring browser checks, saved logins (identities), role-based checks, data-driven cases, manual and hybrid checks (steps a person does), step titles and descriptions for testers, products and flows (one test across several apps and logins), waits/signals, UI tests (layout rules and pictures of key screens at desktop, tablet and phone sizes), suites, schedules and alerts, and running them. Also use for "dogfood", "regression-test a site", "write a check", "add a smoke test", "check the layout on mobile", "visual regression". For an HTTP API (request steps, send_api_request, import_api_tests), use sia-mcp-api-testing. For a failed, slow or flaky run, use sia-mcp-run-debugging instead.
---

# Testing a real website with the ShipItAnyway MCP

ShipItAnyway (SIA) stores browser checks (lists of Playwright steps) and runs them on a shared worker pool.
Over MCP you explore a site in a live browser, turn what you did into a check, harden it, and run it.
SIA also stores **API tests** (HTTP request steps, no browser): for those, use **sia-mcp-api-testing**.

References (read when needed):
- `references/tool-reference.md`: every tool, its key parameters, what it returns.
- `references/steps-and-selectors.md`: step actions, options matrix, selector grammar, variables.
- `references/patterns.md`: recipes (login identity, role matrix, create-and-clean-up, data-driven, email/OTP
  via signal, CI correlation, nightly suite).
- `references/manual-and-hybrid.md`: manual steps, MANUAL and HYBRID checks, goal / title / description /
  expected result for people, and the rules against made-up content.
- `references/flows-and-products.md`: products, flows that switch between apps and logins, product
  environments and logins, product runs, creating apps and products.
- `references/describe-existing.md`: the scan-and-fill pass for checks, flows, apps and products that lack text.

Whole product or app end to end → **sia-full-product-qa**. An HTTP API (endpoints, contracts, an OpenAPI or
Postman file) → **sia-mcp-api-testing**.

When a run fails, switch to the **sia-mcp-run-debugging** skill. For a system you don't know yet, or to validate
requirements, build a model first with **sia-system-model**. If `.sia/system-model.md` exists, read it and build its
check plan: record each saved test id next to its `CHK-` row. Any SIA file you write in a project goes under `.sia/`.

## Never make things up

Selectors, expected text and rules come only from what you observed (`observe`, recorded steps), a document the
user gave you, or the app's source code. Quote page text exactly. When you could not see or read something,
write `[UNVERIFIED]` and ask; never fill it with a likely answer. Details: `references/manual-and-hybrid.md`.

## Write the words, by default

A person who cannot read code must be able to open any check, flow, app or product and see what it is for and
what each step does. So you write the text **yourself, every time, without being asked**. These are defaults,
not options:

| When | You do, in the same call |
|---|---|
| Create a check or flow (`save_test`, `save_flow`, `create_flow`, `create_test`) | `goal` (what it proves) and `description` (what it does). Both are required |
| Record any step (`click`, `type`, `select`, `upload`, `assert`, `wait`, `navigate`, `save_value`, tab tools, `switch_session`) | `title` (required) and a `description`. For asserts, waits and manual steps also `expectedResult` (max 2000 characters), quoting the page text the step checks |
| Edit an existing check or flow for any reason (fix, heal, add a step) | Fill its empty goal, description and step text in the same `update_test` / `update_flow`: still one version |
| Start work in an app or product | `find_missing_text`; fill the gaps in what the task touches, plus up to 10 other items, and report the rest (`references/describe-existing.md`) |
| Create an app or product (`create_app`, `create_product`) | Its `description`, from the system model. No model yet: run the light pass of **sia-system-model** first |

Titles are a verb plus the thing, in the user's words, not the selector's:

| Good | Bad |
|---|---|
| Click Sign in | Click button |
| Enter the admin email | Fill #email |
| Check the order total | Assert text |
| Open the Settings page | Step 4 |
| Wait for the dashboard | Wait for URL /dashboard |

Rules:
- Description: one sentence on what the step does or checks, from what you saw. It can quote the page text.
- **Never invent intent.** If you cannot say honestly what a step is for, leave its title or description blank
  and list the step in your final report. A confident wrong title is worse than none.
- **Never overwrite a person's text** (goal, description, title) unless the user asked for that item. `describe`
  ops and `update_app` / `update_product` refuse non-empty text unless `overwrite: true`; do not set it on your own.
- `goal` / `description` on `update_test` / `update_flow` are **not guarded**: they replace whatever is there.
  Send them only when `get_test` / `get_flow` shows them empty (or the user asked for that item).
- Save results carry `warnings` (steps without a description, a missing goal or description). Fix them before
  you report, or list what stays blank and why.
- If a project requires step titles, a save with a new or changed step lacking one fails with "Steps 3, 5 need a
  title". A recording never hits this: every recording call takes a `title`, and the recorder titles the steps it
  adds itself (the start page "Open the start page", a flow's first switch "Start as <login> in <app>", a popup
  "Switch to the new tab"). For `update_test` / `update_flow` / `create_flow`, add the titles and save again.
- **Indices:** ops (`describe`, `insert`, `replace`, `delete`), `get_test`, `get_flow` and `find_missing_text` use
  0-based `index`. Messages show both: "Step 3 (index 2) has no title" means `index: 2`.

## Workflow

1. **Orient** (never guess IDs)
2. **Prepare the environment** (URLs and secrets as variables)
3. **Explore and record**
4. **Save, read back, harden**
5. **Run and confirm**, then group into suites and schedules
6. **Clean up and report**

### 1. Orient

The server shows only the tools your token allows. If a tool you need is missing, the token lacks its
permission (see the README); say so instead of working around it. For `create_app`, `update_app`,
`create_product` and `update_product` that is expected: say it once and continue (see "Permissions for apps and
products" below); it never stops the checks.

For a test that crosses apps or logins (for example admin creates a dealer, then the dealer signs in), use a
flow: start with `list_organizations` / `list_products` and follow `references/flows-and-products.md`.

- `list_projects` → project id. `list_environments(projectId)` → environment ids and **variable keys**
  (values are write-only and never returned). `list_tests`, `list_suites`, `list_identities`, `list_fixtures`.
- Then `find_missing_text(projectId | productId)`, with those ids: it lists what lacks a goal, description or
  title. Gaps are yours to fill (`references/describe-existing.md`). If `find_missing_text` is not in your tool
  list (a token without `checks:read`, or an older server), skip the scan without stopping, and fill gaps only in
  the checks and flows you open with `get_test` / `get_flow` for the task.
- **Triage first.** When `list_runs` or the project health shows failing or flaky checks: for a single check or
  a small task, report only. List the failing or flaky checks in the report and ask before quarantining,
  renaming or moving any. The full sort-and-act triage below (quarantine, Known bugs suite, `.sia/triage.md`)
  is done only by `sia-full-product-qa` phase 0 or when the user asks for triage. For that triage, sort each one before
  adding new ones: fix the check (`sia-mcp-run-debugging`), known bug in the site, or environment (URL, secret,
  login). Report the sort. A known bug: write it in `.sia/triage.md` with the evidence and the run id; rename its
  check without `[DRAFT] ` if needed, keep or set `quarantined: true` (`update_test`), and put it only in the
  app's "Known bugs (expected to fail)" suite (if that suite does not exist yet, record the move as pending and
  do it when you create suites).
- Read an existing similar check with `get_test` before writing a new one: reuse its selectors and login.
- Throwaway or exploratory work goes in a sandbox project, not the team's real one.

### 2. Prepare the environment

- Base URL and credentials live in an environment: `create_environment(projectId, name, variables)` or
  `set_environment_variables(environmentId, variables)`. Name keys `^[A-Z][A-Z0-9_]*$`, e.g. `BASE_URL`,
  `ADMIN_USERNAME`, `ADMIN_PASSWORD`.
- Steps reference them as `{{BASE_URL}}`; results mask secret values as `***`.
- Never put a literal password, token or personal data in a step, a check name or chat.

### 3. Explore and record

```
start_recording(projectId, url="{{BASE_URL}}/login", environmentId)   # env resolves {{VAR}} in what you type
type(selector, "{{ADMIN_USERNAME}}", title="Enter the admin email", description="Types the admin email on the login form")   # the browser gets the value; the step keeps {{VAR}}
type(selector, "{{ADMIN_PASSWORD}}", title="Enter the admin password", description="Types the admin password (never shown)")   # you never see the secret
click("page.getByRole('button', { name: 'Sign in' })", title="Click Sign in", description="Submits the login form")
wait(for="url", url="/dashboard", title="Wait for the dashboard", description="Waits until sign-in has led to the dashboard")
observe()                              # accessibility snapshot + screenshot: read real roles/names here
navigate("{{BASE_URL}}/settings", title="Open the Settings page", description="Goes to the Settings page")
assert(kind="visible", selector="page.getByRole('heading', { name: 'Settings' })", title="Check the Settings heading", description="The Settings heading is visible")
save_test(name, goal, description, environmentId)   # finishes the recording and creates the check
```

- Every recording call carries `title` (and a `description`): without a title the call is refused.
- Every action returns a fresh snapshot and screenshot. **Read it before the next action**; choose selectors
  from the snapshot, not from guesses.
- Typing `{{VAR}}` values through the recorder is how you explore a page *as a given user* without seeing
  their password.
- `validate_test` (after `finish_recording`, before `save_test`) replays the recording once and reports which
  selectors are ambiguous or missing. Use it on anything non-trivial.

### Several recordings at once

`start_recording` and `start_flow_recording` return a line `recordingId: <id>`. When another agent may be
recording at the same time, pass that `recordingId` on **every** recording call (`observe`, `navigate`, `click`,
`type`, `select`, `upload`, `assert`, `wait`, `finish_recording`, `save_value`, the tab tools, `switch_session`,
`validate_test`, `save_test`, `save_flow`). Without it: one open recording is used; several give the error
"Several recordings are open; pass recordingId"; an unknown id gives "No open recording with id <id>".
Also start with `parallel: true`: without it, a new start stops any open recording that was not started with
`parallel: true` (the old single-recording behaviour). Sub-agents always pass `parallel: true`.
The backend allows 5 recording sessions at once across all users. On a 429 "Too many active recording sessions",
wait the `Retry-After` time and try again.

### Build from steps (drafts)

For variants on pages you have already seen, send the steps in one call instead of recording each action. Use a
recording for multi-page discovery; use `create_test` for variants.

1. Explore with `observe`, which needs an open recording: open one (`start_recording`, read-only browsing) to
   observe the pages, then finish it without saving (or reuse one you already have). Read the roles and names.
   The steps you write go to `create_test`, not into that recording.
2. Write the steps from the snapshot, each with `title`, `description` and, for asserts, waits and manual steps, an
   `expectedResult` quoting the page text.
3. `create_test(projectId, name, goal, description, url, steps, environmentId, identityId?, device?, retryCount?, preflight?)`.
   It runs a selector preflight, signed out and without environment values. In `block` mode (the default) it saves
   only if every step resolves; in `advise` mode it always saves and returns the report. `advise` is automatic when
   `identityId` is set, the url or steps use `{{VAR}}` (the signed-out preflight cannot see those pages), or every
   step is `manual`; a preflight error then never blocks the save. Pass
   `preflight: 'advise'` for a check expected to fail (a Req-only row, a known bug). On save it creates
   `[DRAFT] <name>`, quarantined, and triggers one run. Every result says `preflightMode` (`block` | `advise`).
   An all-manual check is saved as a quarantined draft with no run (`runId: null`, `manual: true`): a person runs it
   in the web app (manual session) and it is promoted after that, never deleted for lacking automated runs.
4. On `saved: false`, read `next`:
   - A preflight failure (block mode: steps `not_found`, `ambiguous` or `action_failed`) saves nothing: fix the
     steps from the preflight and call again. Skipped steps do not block. Only this case means "fix the steps".
   - `quarantineError` set: the draft could not be quarantined and no run started. If `deleted` is false,
     `delete_test` the returned `testId` before you retry; then call `create_test` again.
   In advise mode, read the preflight report anyway: a `not_found` on a signed-out page is expected, elsewhere it
   is a hint to check the step.
5. Wait on the returned `runId` with `get_run(runId)` (`list_runs` for several). If `runId` is null (`runError` is
   set), call `trigger_run(environmentId, testId)` yourself; if that is refused for lack of `runs:trigger`, report it
   and leave the draft. A refusal because the check needs a person (409, "run it manually") is not a failed fix
   round: a person runs it in the web app. The preflight checks selectors only. It skips waits, URL / title /
   hidden asserts, and steps after an unresolved `{{VAR}}` or a session switch. The runs are the real proof.
6. Fix from the run evidence (`sia-mcp-run-debugging`) with `update_test`.
7. Start the second run with `trigger_run(environmentId, testId)`. After two passes in a row, promote it: `update_test` with the name without `[DRAFT] ` and `quarantined: false`.
8. After 3 failed rounds, `delete_test` it and report why.

Never add a `[DRAFT]` check to a suite.

Flows follow the same cycle with the existing tools:
1. `create_flow` with the name `[DRAFT] ...`.
2. `update_flow` with `quarantined: true`.
3. `run_flow` and follow it with `get_run`; fix from the run evidence (`update_flow`) until it passes twice in a row. After 3 failed rounds, `delete_flow` it and report why.
4. After two passes in a row, promote with `update_flow` (name without `[DRAFT] `, `quarantined: false`).

### 4. Save, read back, harden

`get_test(testId)` shows steps with 0-based indices. Edit with `update_test(testId, ops=[...])`:
`insert` (before index; index = step count appends), `replace`, `describe` (text only), `delete`, `move`. Each
op's index refers to the list after the previous op. `insert` and `replace` steps need a `title`.

A check is done when:
- [ ] Every action targets one element (role/label/test-id selector; `exact: true` or `nth` where needed).
- [ ] It **asserts outcomes**, not just clicks: a visible confirmation, a URL, a row in a table, a count.
- [ ] Navigations are followed by `waitForURL` before the next assertion (SPAs).
- [ ] Login is an **identity** (`update_test identityId`), not repeated login steps (see `patterns.md`).
- [ ] Anything it creates is named `…-{{RUN_ID}}` and deleted at the end of the same check.
- [ ] Side-effect checks have `retryCount: 0`; read-only checks may use `retryCount: 1–2`.
- [ ] **Always:** it has a `goal` and a `description`, and every step has a `title` and a `description`,
      written as you went (see "Write the words, by default"). Steps you could not describe honestly are blank
      and listed in your report. Every assert, wait and manual step has an `expectedResult` quoting the page text
      it checks, unless nothing was observed to quote: then it stays blank and is listed in the report (a save warns "Step N (index N-1) has no expected result" for `assert*`, `waitForURL`,
      `waitForSelector` and `manual` steps).
- [ ] Steps the browser cannot do or judge (captcha, phone code, real payment, a visual judgement) are
      `manual` steps with a title, description and expected result, which makes the check HYBRID or MANUAL
      (see `references/manual-and-hybrid.md`).
- [ ] It passes twice in a row (automated checks; a HYBRID check needs a person at each manual step).
- [ ] A capability is not covered by a happy path alone: pair each positive check with its negative check(s)
      (empty required field, invalid input, a limit just outside, a denied role, a forbidden state, cancel
      without saving). A negative's `expectedResult` quotes the refusal message seen; see step 5 of
      sia-system-model.

### 5. Run and confirm

- `trigger_run(environmentId, testId | suiteId[, identityId])` → run id(s). The pool runs a few at a time
  (default 3); the rest wait as PENDING.
- Poll with `list_runs(projectId, since=<ISO time before trigger>, status|testId)`; it is cheaper than
  `get_run` per run. Then `get_run` on anything not PASSED, and follow **sia-mcp-run-debugging**.
- Group stable checks: `create_suite(projectId, name, testIds)`, `update_suite` (replaces the whole list),
  `delete_suite` (refused while a schedule uses it).
- Schedule: `create_schedule(projectId, name, cron, timezone, suiteId|testId, environmentId)`.
  Spread schedules that log in at least 30 min apart (login limit: 10 per 5 min per IP, shared by the pool).
- Alerts: `create_channel(projectId, name, type=slack|telegram, config, onFailed, onRecovered)`.
- Flaky but important: `update_test quarantined: true` keeps it running without failing suites, CI or alerts.
  Fix it and un-quarantine; don't leave it there.

### 6. Clean up and report

- Delete scratch checks, suites and environments you created; list anything you left and why.
- Report per check: id, type (`mode`), what it covers, last run id + status, known limits, and every
  `[UNVERIFIED]` item as a question.
- Report the words too: what text you added to existing items (ids), every step left blank because you could not
  describe it honestly (check id + step number), and anything you could not write for lack of permission.

### Permissions for apps and products

`create_app`, `update_app`, `create_product`, `update_product` need `project:manage` / `products:manage`, which
the SIA plugin preset does not carry. With the preset these tools are usually **not in your tool list at all** (the server hides tools the
token's scopes do not allow). Treat a missing tool exactly like the "ask an admin" error: tell the user once
what the admin must add (`project:manage` for apps, `products:manage` for products), keep the description text
in the model file (`## Purpose`), and carry on with everything else.
The same applies if one returns "This needs the project:manage permission on your token; ask an admin to add it"
(or `products:manage`). Checks and flows do not need these tools. Do not retry, and do not work around it.
That message appears only when the token really lacks the scope; any other `403` (e.g. no role in that app or
product) comes back as the server sent it: tell the user which place refused you.

## Screen sizes

A check runs at one size: its `device`, or the default browser. To also cover other sizes, set
`extraViewports` on `create_test` / `update_test` (up to 9; `null` clears). Each entry is a device preset name or
a custom `{name, width, height, isMobile?, hasTouch?, deviceScaleFactor?}`. Names must differ from the base device
and from each other; `Default` is reserved.

- Use extras only where the layout changes what the user does: a hamburger menu on mobile, a table that
  collapses into cards, a touch-only control. Don't add sizes for pages that just reflow.
- The base run stays the normal run. Each extra adds one run per data case, one after another in one batch.
  Over 100 runs per check per trigger the trigger is refused (a suite skips that check and says why).
- Every size runs the same steps. Extras fit steps that work at every size (a responsive page whose controls
  stay the same). Where the steps differ, write one check per layout with its own `device` (a preset name; custom sizes exist only as extras): the menu is visible on
  desktop; on mobile the hamburger is visible and opens it. Never loosen a selector so it matches both.
- `create_test` preflight runs at the base and every extra. In block mode it refuses and names the failing screen
  size. When several runs start it returns `runIds`, base first.
- `trigger_run(viewport=...)` runs one check at only that size, one run per enabled data case (not saved, not with a suite). `start_recording`
  also takes `viewport` to explore at that size.
- Manual and hybrid checks: each screen size is its own to-do. Saved logins are captured at the base and shared
  by all sizes.

## UI tests (layout rules and pictures)

A UI test (`engine: 'UI'`) checks how screens look, not what they do. At each screen size (by default the app's:
Desktop, Tablet (iPad Pro 11) and Phone (iPhone 15)) it opens each `screen` step, checks it against the app's
layout rules, and takes a picture to compare with the last good one. Browser checks prove behaviour; a UI test
proves the page still fits, nothing overlaps, nothing is cut off, and tap targets are big enough.

- **What to cover.** The key screens and components: the home page, sign-in, the main list and detail pages,
  checkout or the main form, navigation. Take them from the crawl: `list_crawl_screens(projectId, environmentId?,
  identityId?)` returns ready-made `screen` steps; pass the ones you pick to `create_test(..., engine: 'UI')`.
  You do not need every screen. Screens crawled under another login go in a UI test for that login (`identityId`).
- **Setup steps only reach a state.** A UI test holds `screen` steps plus `goto`, `click`, `fill`, `press`,
  `keyboardPress`, `selectOption`, `upload`, `waitForSelector`, `waitForURL` to get there (open a menu, fill a form
  to its error state). No assertions: "Assertions belong in a Browser test". Each screen's `title` is its name in
  the results (unique, ≤ 80 characters); renaming it starts a new picture history.
- **Screen options** (`screen: {...}` on the step): `component` (a selector: check and picture only that element),
  `fullPage`, `masks` (selectors hidden in the picture), `ignoreAreas` (rectangles left out of the comparison),
  `freezeTime` (fixed clock and seeded random), `rules` (extra rules for this screen). Mask only content that
  changes on every run (clock, ads, random avatars, live counters), never something to hide a difference.
- **Screen sizes.** `screenSizes: 'APP'` (default) follows the app; `'OWN'` uses the test's `extraViewports`.
- **Built-in checks.** 14 run on every screen without any rule text (page fits the width, content on screen, no
  overlap, nothing covers a button or link, no cut-off text, images load and are not stretched, no 0 px controls,
  mobile viewport set, focused field not under a sticky bar, tap targets ≥ 24 px, plus warnings for 44 px targets,
  spacing, text under 12 px and tall sticky bars). `get_layout_rules` lists them with their ids and settings.
- **Known issues.** The first time a screen is checked at a size (and data case), what it finds is recorded as
  known and passes. Later runs fail only on new problems. A known problem that goes away is marked fixed; if it
  comes back it is new.
- **Pictures are evidence, not verdicts.** A changed picture never fails a run; it shows what moved. Only a
  `must-stay` rule turns a move into a failure.
- **Create.** `create_test` saves a quarantined `[DRAFT]` and starts its first run, as for any check. It skips the
  selector preflight: try the rules with `test_layout_rules` instead. The first run records what it finds as known,
  so read that run (`get_run` → `layout`) and report the real problems it found instead of hiding them.

### Writing rules

Rules are app-wide text in a CSS-like language (`.layout.css`). A test can add its own in `layoutOverrides`,
and a screen in `screen.rules`. Write a rule only for something the user or the design says must hold:

```
@screen phone { "Checkout button reachable" .checkout-button { visible: yes; min-size: 44px 44px; inside: screen; } }
@on "Checkout" { .order-summary { below: .cart-items; gap: >= 16px; } }
@screen desktop { header nav { must-stay: 4px; } }
@builtin readable-text { min-px: 14px; }
```

Sizes are `desktop`, `tablet`, `phone` (`mobile`), `all` or a size name; `@on` names screens (`"Account *"`).
Properties include `visible`, `width`, `height`, `min-size`, `inside`, `overlap: none`, `left-of` / `right-of` /
`above` / `below` (+ `gap`), `align`, `font-size`, `max-lines`, `text-clipped: no`, `count`, `must-stay` (moves at
most N px from the last good picture) and `css(<property>)`. Add `!warn` to a declaration to report without failing.

1. `get_layout_rules(projectId)`: read the current `source`, its `version` and the built-ins. Edit that text; the
   save replaces the whole text.
2. `test_layout_rules(projectId, testId, source, sizes?)`: **always**, before every save. It tries the draft on the
   test's screens without saving anything (no run, no pictures, no alerts) and lists each problem as NEW (would
   fail) or KNOWN. Line errors come back as "Line N, column M: …". While recording, `recording: true` checks the
   open page at once; try the whole test before saving. If the wait runs out, poll `get_layout_preview(previewId)`.
3. Fix the draft until it finds only real problems. A new rule that fails on today's page has found a real
   problem: report it, don't weaken the rule to make it quiet.
4. `set_layout_rules(projectId, source, note, baseVersion)`, with `baseVersion` = the `version` you read. Results:
   `applied: true` (new version); `applied: false` with `proposal` and `loosenings`; `errors` (nothing saved); or a
   conflict (someone saved first: read again, redo your change on the new text, try it, save).

**Never loosen a check to make a run pass.** Fix the page, or tell the user. A save that checks less (switches a
rule off, fail → warn, widens a limit, removes a selector, ignores more elements, `recordCurrentAsKnown`) is not
applied: the server turns it into a proposal a person accepts or declines in the app (UI tests settings, Agent
proposals). The same holds for a UI test edit that checks less (a new mask, ignore area or component, a screen or
screen size removed, looser overrides): `update_test` returns `applied: false, proposal, loosenings`. Propose a
loosening only when the user agrees the check is wrong; say why in `note`, then tell the user what the proposal
loosens (quote `loosenings`) and that it waits for them. Never try to get around a proposal.

Saving rules needs `layouts:edit` on the token (the SIA plugin preset has it). Without it `set_layout_rules` is not
in your tool list: say so, give the user the draft and the `test_layout_rules` result, and carry on.
`test_layout_rules` also needs `runs:trigger`.
