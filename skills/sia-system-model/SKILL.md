---
name: sia-system-model
description: Use before writing ShipItAnyway checks for a system you don't know yet, from a codebase, user requirements, a live site, or any mix — "model this app", "map the system before testing", "what should we test", "validate these requirements", "build a test plan", "ontology/diagram of the app". Builds an end-user ontology (roles, things, screens, capabilities, states, rules, outside touchpoints) with Mermaid diagrams, traces every requirement to it, lists the gaps between requirements and code, and derives a check plan that sia-mcp-website-testing turns into checks. Not for writing or running checks (sia-mcp-website-testing) or failed runs (sia-mcp-run-debugging).
---

# Modelling a system for end-user testing

ShipItAnyway (SIA) checks a system **the way its users see it**: through a browser, as a role, by what
appears on screen. Before writing checks for an unfamiliar system, build a model of it from that viewpoint.
The model answers: who uses it, what they can see and do, what must be true, and how we would see it fail.

Output: one file, `.sia/system-model.md` in the user's project (template: `references/model-template.md`).
Everything SIA-related in a project (models, plans, notes) goes under `.sia/`, never `sia/`.
Then hand the check plan in it to **sia-mcp-website-testing**.

References:
- `references/model-template.md`: the output file, section by section, with ID scheme and Mermaid shapes.
- `references/extraction-guide.md`: where each element hides in code (by stack), in requirement documents,
  and on a live site.
- `references/element-checklist.md`: the fixed test cases per element type (field, select, upload, table, dialog,
  side-effect button, link, message), derived from the crawl inventory (`ELM-` rows).

## Principles

- **End-user viewpoint only.** Model what a user can see or cause: screens, controls, messages, data shown,
  emails received. Internal parts (queues, tables, services) appear only through an outcome a user observes.
  "Order row inserted" is not testable here; "the order shows in My orders with status Pending" is.
- **Every element has a source and a status.** Source: `code:path:line`, `req:doc#section`,
  `observed:url`, `crawl:<crawlId>`, or `asked:user`. Status:
  - **Confirmed**: requirement and code (or observed site) agree.
  - **Req-only**: required, not found in code or on the site. A check for it should fail today: a gap.
  - **Code-only**: built, not required. Ask whether it is intended; it still gets a check if users can reach it.
  - **Conflict**: requirement and code disagree. Name both versions; the user decides which is right.
  - **Assumed**: inferred, no source. Keep these few and list them as questions.
- **Stable IDs** (`ROLE-`, `ENT-`, `SCR-`, `CAP-`, `ST-`, `RULE-`, `EXT-`, `HOF-`, `DATA-`, `REQ-`, `CHK-`, `FLW-`, `ELM-`) so checks, runs and
  later model revisions refer to the same thing.
- **Names, never values.** Record that a credential or URL is needed as a variable name (`ADMIN_PASSWORD`,
  `BASE_URL`). Never copy secrets, tokens or personal data from `.env`, config, seeds or fixtures.

## Workflow

### 1. Scope and inputs

Find out what you have; don't stop to ask what you can look up.
- **Codebase**: the repo you are in, or a path the user gives.
- **Requirements**: PRD, user stories, tickets, README, acceptance criteria, a pasted brief. Give each
  requirement a `REQ-` ID; split compound ones so each has one verifiable outcome.
- **Live site**: a URL and, if needed, an SIA environment with credentials (`list_environments`).

Mode follows from the inputs:

| Inputs | Mode | Result |
|---|---|---|
| Requirements + code | Reconcile | Full model, gap list both ways. The most useful case. |
| Code only | Recover | The requirements the code implies, each marked Code-only, to confirm with the user. |
| Requirements only | Specify | Model of what *should* exist; every check is Req-only until a site exists. |
| + live site (any mode) | Observe | Start from the crawl inventory (`crawl_app`, below) when the tool is available; use `start_recording` / `observe` to understand what an element does and to confirm messages. |

**Light pass.** **sia-mcp-website-testing** runs a light pass when it needs a product or app description and no
model exists (before `create_app` / `create_product`, or to fill an empty description). Do only: roles (step 1)
and capabilities (step 4), from the live site and any repo available, then write the `## Purpose` section and
nothing else; skip diagrams, reconciliation and the check plan. Hand control straight back.

A large system: model the whole at the level of roles and screens, then go deep only on the area the user
cares about. Say what you left shallow.

### 2. Extract

**Live site: start from the crawl.** If `crawl_app` is in your tool list, map the screens and controls from the
safe crawler instead of clicking around (details: `references/extraction-guide.md`, "Live site: start from the crawl"):
1. Crawl once per role identity, **signed out first** (no `identityId`), then one `crawl_app(projectId, identityId)`
   per role. A crawl blocks data-changing requests (not GET links with side effects) and still puts load and
   sessions on the site: on production, confirm with the user first.
2. Poll `get_crawl(crawlId)` until the status is `COMPLETED`, `PARTIAL`, `FAILED` or `CANCELLED` (it can take minutes).
3. Take screens (`SCR-`) and controls from `list_ui_elements(projectId, environmentId?, identityId?)` (the same `environmentId` and `identityId` as the crawl: each pair is its own inventory), page by page. Every element
   goes under its screen with source `crawl:<crawlId>`; its `revealLabel` is the nav path.
4. An element present for one identity and absent for another is a role difference (a role × capability matrix
   cell) only when both crawls are `COMPLETED` and reached that screen undegraded; otherwise mark the cell unknown
   and confirm with `observe` or the user.
5. Use `observe` only to understand what an element does, not to find it.
- **A model that already exists (ShipItAnyway #117).** To refresh it after a release, use `recrawl_app` (it repeats the
  scope's last crawl with the same settings, in safe mode) and then `get_inventory_diff`. Update only what was
  `added` or `changed`. Mark `removed` elements and keep them. List the `affectedChecks` for the user, and never
  delete them yourself.
- If `get_crawl` returns a `hint` (screens that load data by POST look empty in safe mode), pass it on to the user
  with the endpoints listed. **Never add `allowPosts` without the user's OK.**
- If the tool answers "not enabled" or "off for this app", or there is no identity for a role, fall back to the exploration below and
  say so (which roles were crawled and which were explored by hand).

**Screen states (ShipItAnyway #115).** A crawl sees only the data that happens to exist, so controls that appear in
one state only (Refund on a Paid order, "Create your first order" on an empty list, Retry on a failed load) are
missed. If `set_screen_state` is in your tool list, once each entity's state diagram is known (item 5 below; `ST-`
ids there name transitions, so a state is named by its entity and the state, e.g. `ENT-order:Paid`):
1. For each screen that shows an entity with more than one state, call `set_screen_state(projectId, screen, name,
   kind: 'status', modelStateId: 'ENT-<entity>:<state>')` per state, with a `url` that shows a record (or a filtered
   list) in that state when one exists, a `marker` (the status text the page shows) and `dataNeeded` in plain words
   ("an order in status Paid"). For each list screen, add `kind: 'empty'`, `kind: 'error'` and `kind: 'loading'`
   states with `stubs` on the endpoint the code or the network log shows it reads. Each stub is `{ url, method?,
   respond }`: `url` a full-URL glob (`{{BASE_URL}}/api/orders*`), `method` GET (default) or HEAD, and `respond`
   `{ status: 200, body: '[]' }` for empty, `{ status: 500 }` or `'abort'` for error, `'hang'` for loading. Other
   methods are refused (400).
2. A state that only a check can create gets `setupTestId` only when its `DATA-` account is cleared for writing and
   the environment has `allowDataChanges: true`. At this step no `DATA-` account is cleared yet (the default is no
   writes until the checkpoint), so register it now without `setupTestId`: it shows as `missing` with what it needs,
   and the `missing` → `DATA-` setup row of the check plan adds the setup check after the checkpoint clears it.
3. `crawl_app(projectId, environmentId?, identityId?, stateId)` for every state that can be reached, then
   `list_screen_states` for the grid. Elements found only in one state are listed under that state
   (`ENT-<entity>:<state>`) with source `crawl:<crawlId> state:<name>`; an element present in one state and absent in
   another is expected-absent there (a forbidden-transition control), not a gap.

Follow `references/extraction-guide.md`. Collect, in this order (each step narrows the next):

1. **Roles** (`ROLE-`): every kind of user, plus *anonymous* and *other tenant/outsider*.
2. **Entities** (`ENT-`): the things users see or create, their user-visible fields, how a user tells two
   apart (name, number), and their relations (owns, contains, assigned to).
3. **Screens** (`SCR-`): routes/pages, who can open them, how you get there (nav path).
4. **Capabilities** (`CAP-`): *role* does *verb* on *entity* at *screen* → *observable outcome*. One per verb.
5. **States** (`ST-`): lifecycle of each entity with more than one status; transitions name the capability
   that causes them and the role allowed to.
6. **Rules** (`RULE-`): validation, limits, uniqueness, permissions, business rules; each with the message or
   behaviour a user sees when it is broken.
7. **External touchpoints** (`EXT-`): email, SMS/OTP, payment, OAuth, webhooks, scheduled jobs, time-based
   expiry. These decide which SIA features a check needs.
8. **Hand-offs** (`HOF-`): where one app's action shows up in another app, for another role or in another
   product. Each row: from app · role · action, to app · role · observable outcome. Each gets at least one positive and one negative flow (or a negative with `n/a: <why>`).
9. **Test data** (`DATA-`): which accounts and variables the checks use and which may be written with. Names
   only, never values. The default is **no write** until the user clears it at the checkpoint. Note, per row, the
   environment it would write on and whether that environment has `allowDataChanges: true` (`get_environment`).
   Writing needs both: the user's OK **and** a write-enabled environment. A write-enabled environment never
   replaces the user's OK; a production environment (`isProduction: true`) is never written to.

Then write the model's `## Purpose` section: one paragraph per product and per app (what it is for, who uses it),
from roles and capabilities. Mark anything you could not confirm `[UNVERIFIED]`.

### 3. Reconcile requirements

For every `REQ-`: link the `CAP-`/`RULE-`/`ST-` items that satisfy it, set its status, and write its
acceptance criteria as observable outcomes ("sees", "can't open", "receives"). A requirement with no
observable outcome gets rewritten into one, or flagged as not end-user testable (performance, internals)
with what would test it instead.

Then the reverse pass: capabilities and rules with no requirement are Code-only.

### 4. Draw

Mermaid inside the model file (shapes in the template):
- **Domain map**: entities and relations, with the roles that act on them.
- **Screen map**: navigation between screens, labelled by role where access differs.
- **State diagram** per stateful entity.
- **Role × capability matrix** as a table (allowed / denied / not applicable), the source of permission checks.

Keep each diagram readable (≤ ~25 nodes). Split by area rather than cram.

### 5. Derive the check plan

Each `CHK-` covers listed IDs and becomes one SIA check. Derive mechanically, then prune. Plan like a QA
engineer: **positive and negative checks** (see below the table).

| Model element | Checks |
|---|---|
| `CAP-` | Happy path (positive): do it, assert the outcome the user sees. Plus its negative check(s). |
| Matrix cell *denied* | Denied role: control absent **and** direct URL refused (catches UI-only gating). |
| `ST-` transition | Reach the source state, trigger, assert the new state is shown. Plus one forbidden-transition check per stateful entity. |
| `RULE-` | One violating input per rule, assert the message (negative); a valid input just inside the limit (positive); boundary values as data cases. |
| `EXT-` email/OTP/callback | `waitForSignal` + `resume_run`; time-based → `durableWait`. |
| Created data | Named `…-{{RUN_ID}}`, deleted in the same check, `retryCount: 0`. |
| Crawled `write` / `destructive` element whose resource has `hasDelete: false` (`get_crawl` resources) | Plan it as "creates data that can't be cleaned up: needs a write-enabled environment and the user's OK" (Coverage `blocked: …` until then; see ShipItAnyway #111, #112, #119). A write-enabled environment is one with `allowDataChanges: true`; only a project admin can turn it on, in the web app. Once unblocked, the check still names its data `…-{{RUN_ID}}` so leftovers can be found and removed by hand. A `destructive` row's check acts on a seeded fixture item kept for that check, never on shared data. |
| Secret shown / masked | Assert the mask or its absence; never put the secret value in an assertion. |
| Crawled element (`list_ui_elements`) | Its checklist rows from `references/element-checklist.md` (`ELM-<n>.<case>`): every case planned or `n/a: <why>`, positive and negative, boundaries and formats as data cases. |
| `SCR-` | Load + key content check (a heading or value the user sees). |
| List or table screen | Search, sort, filter and pagination checks, for the controls it has. |
| Form | Valid submit (positive) + required-field check + cancel-without-saving check (negatives). |
| `HOF-` | One flow (`FLW-`): act in the first app, assert the outcome in the other (positive). Plus a negative flow: a refused or cancelled action in the first app does not show up, or is not actionable, in the other. |
| `REQ-` Req-only | Check written anyway, expected to fail: it documents the gap. Mark it. |
| Screen state (`list_screen_states`) `missing` | A `DATA-` setup row: the data it needs (`needs`), on a write-enabled environment with the user's OK; once its `DATA-` account is cleared, `set_screen_state` with the setup check's `setupTestId`, then `crawl_app` with its `stateId`. Without that: Coverage `blocked: needs data in state <name>`. Never dropped silently. |
| Screen state controls (present only in one state) | Reach the state (its URL or setup), use the control, assert the outcome (positive); assert it is absent in a state where it is expected-absent (negative). |

**Positive and negative.** Every plan row has a **Kind**: `positive` (the action succeeds and the user sees the
right outcome) or `negative` (the system correctly refuses or handles bad input or state, and the user sees the
right message). Every `CAP-`, every form, every `RULE-`, every `ST-` transition and every `HOF-` gets **at least
one positive and at least one negative row**. If a negative truly does not apply, write the negative row anyway
with Coverage `n/a: <why>`. A happy path alone never covers an element. Derive negatives from:
- a required field left empty;
- an invalid format (email, number, date, file type);
- a boundary just outside the limit (and just inside it as a positive);
- a duplicate where the value must be unique;
- a denied role: control absent **and** direct URL refused;
- a forbidden state transition;
- a non-existent record, or another tenant's record, opened by URL;
- cancel or back without saving leaves the data unchanged;
- a double submit creates one item, not two;
- an expired or invalid session or link, where the app has one.

The expected result of a negative quotes the exact refusal message that was seen (page, code or document); never
an invented one. Not observed yet: `[UNVERIFIED]`.

A check that writes data with an account whose `DATA-` row says no write is not run: its Coverage is
`blocked: needs a writable test account`. One that writes on a locked or `isProduction` environment is not run
either: `blocked: needs a write-enabled environment (ask a project admin)`.

Every plan row has a **Coverage** cell: a test or flow id, or `blocked: <reason>`, `known bug: <bug id>`,
`n/a: <why not end-user testable>`. An empty cell means not done, so completeness is checkable. Cells are empty at plan time; fill one when a
test or flow is saved, or when the row is ruled blocked, known bug or n/a.

Prioritise: P1 = core journeys and permission denials, P2 = rules and states, P3 = edge cases.
Also list what the plan needs from SIA: environment variable **names**, one identity per role, data cases,
suites (smoke = P1, regression = all), and anything a check can't do (two browsers at once, native apps, …).
Check what already exists first (`list_environments`, `list_identities`, `list_suites`) and reuse it.

### 6. Write Purpose to SIA, review with the user, then hand off

When run by sia-full-product-qa as a per-app model agent, stop after step 5: the orchestrator's checkpoint replaces this review.

First, without being asked: write each paragraph of the model's `## Purpose` section to SIA, **only where the
description is empty**. `list_products` / `list_projects` / `get_product` show current descriptions. Then
`update_product(productId, description)` for a product and `update_app(projectId, description)` for an app; do
not pass `overwrite` unless the user asked you to replace that one (they refuse non-empty text). If the product
or app does not exist yet, `create_product(name, description)` / `create_app(name, description, startUrl?,
productId?)` with that paragraph. These tools need `project:manage` / `products:manage` on the token, and with the
plugin preset they are usually not in your tool list at all: treat a missing tool exactly like the "ask an
admin to add it" error: tell the user once what to add, keep the Purpose in the model file, and continue.


Then show the user: counts per element, the gap list (Req-only, Code-only, Conflict), and the open questions
(Assumed). The full-product skill shows the `DATA-` rows at its checkpoint, so the user clears which accounts
may write. Ask them to resolve conflicts before checks are written for those items: a check encodes one answer.

Then switch to **sia-mcp-website-testing** and build the plan in priority order. When a check is saved, record its
SIA test id next to its `CHK-` row. Update the model when the system or requirements change; keep IDs stable,
mark removed items instead of renumbering.
