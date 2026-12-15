# `.sia/triage.md`, `.sia/crawls.md`, `.sia/plan.md` and `.sia/coverage.md`

The four files the orchestrator writes, in the user's project under `.sia/`. Names only, never secret values.
Ids (`CHK-`, `FLW-`, `HOF-`, `DATA-`, `BUG-`, `WP-`) stay stable across reruns: never renumber.

## `.sia/triage.md` (phase 0)

````markdown
# Triage: <product>

Date: <YYYY-MM-DD> · Runs read: last 30 days · Stale read-only suites rerun: <suite names + run ids, or "none"> (write suites wait for the checkpoint)

## What exists

| App (project) | Checks | Flows | Suites | Schedules | Pass rate (30 days) | Missing text (find_missing_text) |
|---|---|---|---|---|---|---|
| <app> | 42 | 3 | 2 | 1 | 81% | 12 checks, 37 steps |

## Failing or flaky checks

| Check (id) | Last runs | Sort | Evidence | Action |
|---|---|---|---|---|
| <name> (<testId>) | 901 failed, 877 passed | fix the check | step 4 selector not found (run 901) | debug in phase 5 |
| <name> (<testId>) | 902 failed, 880 failed | known bug BUG-1 | "Error 500" on Save (run 902, screenshot) | pending: rename without `[DRAFT] ` if needed, keep quarantined, move to Known bugs suite (done in the suites step) |
| <name> (<testId>) | 903 failed | environment | BASE_URL points at a removed host | variable named for the user |

Sort is one of: `fix the check`, `known bug BUG-n`, `environment`.

## Bugs

The one list of bugs for the whole pipeline: phases 0, 4 and 5 add `BUG-n` rows here (health findings too, from
`get_health`: What the user sees = the finding's `bug.title`, Check = `<health testId> · <element>`); phase 7 copies
the table into `.sia/coverage.md`.

| ID | App | What the user sees | Check | Run |
|---|---|---|---|---|
| BUG-1 | <app> | Save shows "Error 500" for a name with an apostrophe | <testId> | 902 |
| BUG-2 | <app> | Server call failed on "Export" (/orders) | <health testId> · Export | 915 |

## Health follow-ups

From the phase-5 health pass; phase 7 copies them into the follow-ups of `.sia/coverage.md`.

- blocked: /api/payments: creates data that can't be cleaned up: needs a write-enabled environment and the user's OK
- leaves data: Creates an order (<testId>) → /api/orders
````

## `.sia/delta.md` (delta mode, ShipItAnyway #117)

One section per app and role that was crawled again, written by the orchestrator from `get_inventory_diff`. The
lists come straight from the tool. Nothing in this file deletes anything.

````markdown
# Delta: <product>

Date: <YYYY-MM-DD>

## <App> · <Role> (<environmentId>) · <fromCrawlId> → <toCrawlId>

Summary: +6 elements, −2, ~1 changed, 3 checks affected · not compared: </reports (PARTIAL)>

| Change | Screen | Kind | Name | Coverage / fields | Plan |
|---|---|---|---|---|---|
| added | /orders | button | Export CSV | untested | new row |
| changed | /orders | button | Save order (was "Submit") | name | review CHK-… |
| removed | /settings | link | Legacy billing | | mark removed; keep checks |

Affected checks (review, never delete): <code> <name> (removed: <element>), …

## <App> · <New role> (<environmentId>) · added · <crawlId>

New role since the last run: first crawl, every element is new. Plan it like a full run for this role.
````

## `.sia/crawls.md` (phase 1a)

One row per app and role crawled. The orchestrator fills it from `crawl_app` and `get_crawl` (never from element
lists), and adds Modelled screens from each model agent's `INV` after phase 1b.

````markdown
# Crawls: <product>

Date: <YYYY-MM-DD> · Mode: safe (no data changes; a Note marks any existing write crawl reused) · Crawler: <enabled / not available (older server) / not enabled on the server>

| App | Role (identity) | Environment | Crawl | Status | Screens | Elements | Modelled screens | Note |
|---|---|---|---|---|---|---|---|---|
| Storefront | Customer (<identityId>) | <environmentId> | <crawlId> | COMPLETED | 12 | 140 | 12 | |
| Storefront | Guest buyer (<identityId>) | <environmentId> | <crawlId> | PARTIAL | 9 | 88 | 9 | stopped: maxScreens |
| Back office | Admin (<identityId>) | <environmentId> | <crawlId> | COMPLETED | 20 | 310 | 20 | hint: /reports loads by POST /api/reports/search (question) |
| Back office | Support (<identityId>) | <environmentId> | <crawlId> | FAILED | – | – | – | blocked: crawl failed: login failed |
| Back office | signed out | <environmentId> | – | not crawled | – | – | – | public pages from code |
````

Status is the crawl's own status from `get_crawl`; a blocked reason always goes in Note. An app that was not
crawled has one row with Status `not allowed`, `not available (older server)`, `not enabled
on the server` or `off for this app`.

## `.sia/plan.md` (phase 3, the checkpoint page)

Short enough to read in two minutes. The full rows stay in `.sia/system-model.md`; this page summarises them.

````markdown
# Test plan: <product> (awaiting your approval)

Reply once with: approve (or changes), which DATA- accounts may write, your reading of each Conflict, your answer
to each crawl question in the Inventory table, and an alert
channel type (slack or telegram) and name (optional; never paste the webhook URL or bot token here). After that
the build runs without further questions.

## Counts

| App | ROLE | SCR | CAP | ST | RULE | EXT | HOF | CHK (positive / negative) | FLW (positive / negative) | Already covered (phase 0) |
|---|---|---|---|---|---|---|---|---|---|---|
| <app> | 4 | 18 | 31 | 9 | 14 | 2 | – | 96 (51 / 45) | – | 12 |
| Product | – | – | – | – | – | – | 5 | – | 9 (5 / 4) | 0 |

Every CAP, form, RULE, ST transition and HOF has a positive and a negative check, or a negative marked
`n/a: <why>`.

Checklist rows per app: `<app>: ELM <rows> (<positive> / <negative>, <n/a> n/a), <checks> checks`. Then the creating rows
blocked by `hasDelete: false`: `ELM-<n>.<case> <action> → <resource>: creates data that can't be cleaned up`.

## Inventory (crawl)

Copied from `.sia/crawls.md`: what the safe crawler found per app and role, and how much of it the model holds.

| App | Role | Status | Screens | Elements | Modelled screens | Note |
|---|---|---|---|---|---|---|
| Storefront | Customer | COMPLETED | 12 | 140 | 12 | |
| Storefront | Guest buyer | PARTIAL | 9 | 88 | 9 | stopped: maxScreens |
| Back office | Admin | COMPLETED | 20 | 310 | 20 | /reports loads by POST /api/reports/search: may a later crawl read it? (your answer) |
| Back office | Support | blocked: crawl failed: login failed | – | – | explored by hand | fix this login in the web app |

Blocked roles were modelled from the code and by hand; their elements are not counted until a crawl succeeds.
An app not crawled at all: one row with Status `not allowed`, `not available (older server)`, `not enabled on
the server` or `off for this app`, and Modelled screens `explored by hand`.

## Conflicts and Req-only gaps

| ID | Kind | Requirement says | Code / site does | Check will expect |
|---|---|---|---|---|
| ST-order-cancel-paid | Conflict | paid orders can't be cancelled | Cancel shown on paid orders | your answer |
| REQ-12 | Req-only | export to CSV | no export found | fail (documents the gap) |

## Test data (DATA-)

| ID | Variable or identity name | App | Role | Environment (data changes) | May write? | What writing creates or changes | Checks that need write |
|---|---|---|---|---|---|---|---|
| DATA-1 | CUSTOMER_USERNAME / CUSTOMER_PASSWORD | Storefront | ROLE-customer | storefront-staging (allowed) | **your answer** (proposed: yes) | orders, cart | 14 |
| DATA-2 | ADMIN_USERNAME / ADMIN_PASSWORD | Back office | ROLE-admin | back-office-staging (locked) | **your answer** (proposed: no) | refunds, order status | 6 |

Accounts you do not clear stay read-only; their write checks become `blocked: needs a writable test account`.
A row whose environment is locked (`allowDataChanges` false) stays read-only even if you clear it: its write checks
become `blocked: needs a write-enabled environment (ask a project admin)`. Production environments are never written to.

## Suites and schedule

| Suite | Checks | Schedule (timezone) |
|---|---|---|
| Storefront Smoke (P1) | 22 | Nightly 01:00 |
| Storefront Regression (read-only) | 70 | Nightly 01:30 |
| Storefront Lifecycle (writes data, on demand) | 14 | On demand |
| Storefront Known bugs (expected to fail) | 3 | On demand |
| <Product> Flows | 4 (1 more on demand, listed only) | Nightly 02:00, set up in the web app (flows can't be put in a suite or schedule over MCP) |

Suites that would be empty are not created.

Alert channel: <your answer: slack or telegram, and a name, or none for now>. Its webhook URL or bot token is
entered in the web app (or a private secret prompt, if this agent has one), never in chat.

## Work packages

| WP | App · area or hand-off group | Rows | Writes with | Order |
|---|---|---|---|---|
| WP-1 | Storefront · catalogue | CHK-1..CHK-8 | none | wave 1 |
| WP-2 | Storefront · checkout | CHK-9..CHK-15 | DATA-1 | wave 1 |
| WP-9 | Product · orders hand-offs | FLW-1..FLW-3 | DATA-1 | after WP-2, WP-6 |

Packages that write are proposed assuming their DATA- account is cleared. If you do not clear it, the package is
dropped and its rows become `blocked: needs a writable test account`. A package whose environment is locked is dropped
the same way, with `blocked: needs a write-enabled environment (ask a project admin)`. At most 3 packages build at a time.

## Your answers

<filled in by the orchestrator after the reply: date, approval, DATA- decisions, Conflict decisions, channel>
````

## `.sia/coverage.md` (phase 7)

Every model id appears once, from the merged check plan in `.sia/system-model.md`. The pipeline is done only when
no Coverage cell is empty.

````markdown
# Coverage: <product>

Date: <YYYY-MM-DD> · Plan approved: <date> · Model: .sia/system-model.md

## Summary

- Model items: <n> (n/a: <n>) · Checks: <n> (positive <n> / negative <n>) · Flows: <n> (positive <n> /
  negative <n>) · Suites: <n> · Schedules: <n>
- Elements with both a positive and a negative (CAP, form, RULE, ST, HOF): <n> / <n>
- Coverage: <covered> / <all items that are not n/a or excluded> = <x>%
- Bugs found: <n> · Blocked: <n> · Questions: <n>
- Elements (crawled): <tested> / <total> tested, <excluded> excluded, <pending> pending, <untested> untested (from
  `get_ui_coverage`; pending = untested but reached by a known-bug, blocked or manual check)

Covered = a passing check or flow id, or `known bug: BUG-n`. Blocked items are not covered. An all-manual draft
(`manual: awaiting person run`) fills its Coverage cell with the check id but is not covered until a person has
passed it in the web app; list it under follow-ups.

## Items

One line per plan row (a model id has several: at least one positive and one negative).

| Model id | Element | App | Covered by (CHK/FLW) | Kind | Coverage | Last run | Status |
|---|---|---|---|---|---|---|---|
| CAP-order-cancel | Customer cancels a pending order | Storefront | CHK-1 | positive | 4f1c…e2 | 884 | passed |
| CAP-order-cancel | Paid order has no Cancel | Storefront | CHK-2 | negative | known bug: BUG-2 | 886 | failed (expected) |
| HOF-1 | Order placed shows in Back office | Product | FLW-1 | positive | 0c2d…5b | 893 | passed |
| HOF-1 | Cancelled order can't be shipped in Back office | Product | FLW-2 | negative | 5e9a…10 | 895 | passed |
| CAP-order-refund | Admin refunds a paid order | Back office | CHK-5 | positive | blocked: needs a writable test account | – | – |
| CAP-report-view | Admin views the sales report (negative) | Back office | CHK-9 | negative | n/a: read-only page with no input or state to refuse; role denial is CHK-10 | – | – |
| REQ-9 | Page loads under 2 s | – | – | – | n/a: not end-user testable; use a load test | – | – |

Coverage is a test or flow id, `blocked: <reason>`, `known bug: <bug id>`, `n/a: <why>`, or `excluded: <reason>`
(an `EL-` row excluded with `set_element_exclusion`). Never empty. Like `n/a`, `excluded` rows are left out of the
coverage % total.
Common blocked reasons: `needs a writable test account`, `needs a write-enabled environment (ask a project admin)`,
`missing <VAR>`, `environment: <why>`,
`could not pass in 3 rounds: <reason>`.

## Elements

One block per app and login that was crawled, from `get_ui_coverage` (its `screens` lines as they are). Under each
screen, every element still `untested` with its `EL-` row, every exclusion with its reason, and every element whose
only check is a known bug, blocked or manual as `pending CHK-n (known bug / blocked / manual)`. Pending elements do
not block done; untested ones block it until the single extra round of phase 7, after which they are follow-ups.
For an app or role that was not crawled write "Not crawled (<reason from `.sia/crawls.md`>)".

```markdown
### Storefront — as Customer

- /orders 38/43 tested (2 excluded, 1 pending, 2 untested)
  - EL-3fa9c2d1 "Export" (button, SCR /orders → "Export"): untested
  - EL-77b0e415 "Print" (button, SCR /orders → row 1 "⋮" → "Print"): untested
  - "Logo" (link): excluded: decorative
  - EL-c41d08aa "Refund" (button, SCR /orders → row 1 "⋮" → "Refund"): pending CHK-12 (known bug)
- /orders/:id 12/12 tested
```

## Screen states

Only when `list_screen_states` exists (ShipItAnyway #115). One block per app and login, its `lines` as they are,
then every `missing` state with its reason: a `DATA-` setup row, or `blocked: needs data in state <name>`. Every
state of the grid has a line here; one without a line means not done.

```markdown
### Storefront — as Customer

- /orders/:id · Paid (ENT-order:Paid): covered, 2/2 tested, 1 state-only; expected absent: Cancel order (in Pending)
- /orders/:id · Pending (ENT-order:Pending): crawled, 1/3 tested, 1 state-only (EL- rows above)
- /orders/:id · Refunded (ENT-order:Refunded): missing: blocked: needs data in state Refunded (no write-enabled environment)
- /orders · empty: covered, 1/1 tested
- /orders · error: covered, 1/1 tested
- /orders · loading: covered, 0/0 tested
```

## Bugs

Copied from the Bugs table of `.sia/triage.md`.

| ID | App | What the user sees | Check | Run |
|---|---|---|---|---|

## Blocked

| Model id | Reason | What unblocks it |
|---|---|---|
| CAP-order-refund | needs a writable test account | clear DATA-2 for writing |
| CAP-order-cancel | needs a write-enabled environment (ask a project admin) | ask a project admin to allow data changes on back-office-staging |

## Suites, schedules and alerts

| Suite (id) | Checks | Schedule (cron, timezone) | Last suite run |
|---|---|---|---|

Alert channel: <name (id); or "follow-up: create <type> channel <name> in the web app"; or "none given">

## Follow-ups for the web app

| Item | Why not done over MCP |
|---|---|
| `<Product> Flows` suite with FLW-… and its nightly schedule | `create_suite` takes check ids only; `create_schedule` takes a suite or check |
| Alert channel <type> <name> | its webhook URL or bot token must not pass through chat |
| Variable <VAR> | missing credential; rows blocked: … (set it in the web app; never in chat) |
| Health follow-ups (`blocked: <resource>: <reason>`, `leaves data: <check> → <resource>`) | copied from `.sia/triage.md`; a data cycle needs a write-enabled environment, a check that leaves data needs a delete step |
| `## Purpose` paragraphs of `.sia/system-model.md` (per product and app) | not written to SIA in full-product mode (sia-system-model step 6 is skipped); add them to each app and product description in the web app, or run sia-system-model step 6 |

## Text left blank

| Check (id) | Step | Missing |
|---|---|---|

## Questions ([UNVERIFIED])

1. <question, with the check or model id it blocks>
````
