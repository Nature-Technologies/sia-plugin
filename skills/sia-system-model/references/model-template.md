# `.sia/system-model.md` template

Copy the skeleton, fill every section, delete example rows. Tables over prose. Every row has a source and a
status (`Confirmed`, `Req-only`, `Code-only`, `Conflict`, `Assumed`; see SKILL.md).

````markdown
# System model: <system name>

Mode: Reconcile | Recover | Specify (+ Observe) · Updated: <YYYY-MM-DD> · Scope: <whole system | area>
Inputs: <repo@commit>, <requirement docs>, <site URL / SIA environment name>

## Summary

| Element | Count | Req-only | Code-only | Conflict | Assumed |
|---|---|---|---|---|---|
| Capabilities | 24 | 3 | 2 | 1 | 0 |
| Rules | 11 | 1 | 4 | 0 | 2 |

Shallow areas (not modelled in depth): <list, or "none">.

## Purpose

One short paragraph per product and per app: what it is for and who uses it, in plain words, from what you read
or saw (never guessed). SIA stores these as the product/app description, written to SIA only where it is empty.

**Product: Shop.** Online store where customers browse products and pay by card, and staff process orders.
- **App: Storefront** (`https://shop.example.com`). Customers browse, add to cart and check out.
- **App: Back office** (`https://admin.example.com`). Staff review orders and issue refunds.

## Roles

| ID | Role | How a user becomes it | Sees / can't see | Source | Status |
|---|---|---|---|---|---|
| ROLE-anon | Anonymous | not signed in | public pages only | code:src/router.ts:12 | Confirmed |
| ROLE-admin | Admin | role=admin on the account | everything in its tenant | req:prd.md#roles | Confirmed |
| ROLE-outsider | Other tenant | signed in, different organisation | nothing of this tenant | asked:user | Assumed |

## Entities

| ID | Entity | User-visible fields | Told apart by | Relations | Source | Status |
|---|---|---|---|---|---|---|
| ENT-order | Order | number, items, total, status, date | order number | belongs to ENT-customer; has ENT-item | code:prisma/schema.prisma:40 | Confirmed |

```mermaid
classDiagram
  direction LR
  Customer "1" --> "*" Order : places
  Order "1" *-- "1..*" Item : contains
  Admin ..> Order : refunds
```

## Screens

| ID | Screen | URL | Roles allowed | Reached from | Source | Status |
|---|---|---|---|---|---|---|
| SCR-orders | My orders | /orders | ROLE-customer | header › Orders | code:src/pages/orders.tsx:1 | Confirmed |

```mermaid
flowchart LR
  login[SCR-login] --> dash[SCR-dashboard]
  dash -->|customer| orders[SCR-orders]
  dash -->|admin only| admin[SCR-admin]
```

## Capabilities

| ID | Role | Action | Entity | Screen | Observable outcome | Source | Status |
|---|---|---|---|---|---|---|---|
| CAP-order-cancel | ROLE-customer | cancel | ENT-order | SCR-order-detail | status shows "Cancelled"; Cancel button gone | code:src/api/orders.ts:88 | Confirmed |

### Role × capability

| Capability | anon | customer | admin | outsider |
|---|---|---|---|---|
| CAP-order-cancel | denied (redirect to login) | allowed (own orders, status Pending) | allowed | denied (404) |

## States

### ENT-order

```mermaid
stateDiagram-v2
  [*] --> Pending : CAP-order-place
  Pending --> Paid : EXT-payment ok
  Pending --> Cancelled : CAP-order-cancel
  Paid --> Refunded : CAP-order-refund (admin)
```

| ID | From → To | Trigger | Allowed roles | Shown as | Source | Status |
|---|---|---|---|---|---|---|
| ST-order-cancel | Pending → Cancelled | CAP-order-cancel | customer, admin | badge "Cancelled" | code:src/api/orders.ts:90 | Confirmed |
| ST-order-cancel-paid | Paid → Cancelled | CAP-order-cancel | none | Cancel button absent | req:prd.md#refunds | Conflict: code allows it |

## Rules

| ID | Rule | Applies to | User sees when broken | Source | Status |
|---|---|---|---|---|---|
| RULE-qty-max | quantity 1–10 per item | CAP-cart-add | "Maximum 10 per order" | code:src/cart.ts:31 | Code-only |

## External touchpoints

| ID | What | Trigger | SIA approach | Source | Status |
|---|---|---|---|---|---|
| EXT-email-verify | verification email with link | sign-up | waitForSignal "verify" + resume_run with the link | req:stories.md#US-3 | Confirmed |
| EXT-cart-expiry | cart empties after 30 min | time | durableWait "31m" | code:src/jobs/cart.ts:5 | Code-only |

## Hand-offs

Where an action in one app shows up in another app, for another role or in another product. Each row gets at least one
positive and one negative flow in the check plan (or a negative with `n/a: <why>`).

| ID | From app · role · action | To app · role · observable outcome | Source | Status | Flow |
|---|---|---|---|---|---|
| HOF-1 | Storefront · customer · places an order | Back office · staff · order shows in Orders with status Pending | code:src/api/orders.ts:60 | Confirmed | FLW-1 |

## Test data plan

Names only, never values. **May write** is `no` until the user clears it at the checkpoint. A check that writes
with a no-write account gets `blocked: needs a writable test account` in Coverage. **Environment (data changes)** is
the environment the row writes on and its `allowDataChanges` flag (`get_environment`); a check that writes on a locked
or `isProduction` environment gets `blocked: needs a write-enabled environment (ask a project admin)`, even when cleared.

| ID | Variable or identity name | App | Role it plays | Environment (data changes) | May write (yes/no) | What writing may create or change | Cleanup |
|---|---|---|---|---|---|---|---|
| DATA-1 | CUSTOMER_USERNAME / CUSTOMER_PASSWORD | Storefront | ROLE-customer | storefront-staging (allowed) | yes | orders, cart | delete in the same check |
| DATA-2 | ADMIN_USERNAME / ADMIN_PASSWORD | Back office | ROLE-admin | back-office-staging (locked) | no | refunds, order status | none: read-only until cleared |

## Requirements

| ID | Requirement (as written, short) | Acceptance (observable) | Covered by | Status |
|---|---|---|---|---|
| REQ-7 | Customers can cancel unpaid orders | customer sees Cancelled; paid orders show no Cancel | CAP-order-cancel, ST-order-cancel, ST-order-cancel-paid | Conflict |
| REQ-9 | Page loads under 2 s | not end-user testable in SIA; use a load test | — | n/a |

## Gaps and questions

1. **Conflict** ST-order-cancel-paid: requirement forbids cancelling paid orders, code allows it
   (src/api/orders.ts:90). Which is right?
2. **Req-only** REQ-12 export to CSV: no export found in code.
3. **Code-only** RULE-qty-max: intended limit? Not in requirements.
4. **Assumed** ROLE-outsider sees 404 (not 403) for another tenant's order.

## Check plan

Needs from SIA:
- Environment variables (names only): BASE_URL, CUSTOMER_USERNAME, CUSTOMER_PASSWORD, ADMIN_USERNAME, ADMIN_PASSWORD
- Identities: customer, admin, outsider
- Suites: smoke (P1), regression (all)
- Not checkable here: <e.g. two users editing at once; native mobile app>

Example shown after build: at plan time every Coverage cell is empty.

| ID | Check | Kind | Type | Covers | Role (identity) | Data / cases | SIA features | Priority | Expect | Coverage | SIA test id |
|---|---|---|---|---|---|---|---|---|---|---|---|
| CHK-1 | Customer cancels a pending order | positive | browser | CAP-order-cancel, ST-order-cancel, REQ-7 | customer | order-{{RUN_ID}} | RUN_ID cleanup, retryCount 0 | P1 | pass | | |
| CHK-2 | Paid order has no Cancel | negative | browser | CAP-order-cancel, ST-order-cancel-paid, REQ-7 | customer | — | — | P1 | **fail (Conflict)** | known bug: BUG-12 | |
| CHK-3 | Outsider can't open another tenant's order | negative | browser | matrix outsider | outsider | — | direct URL | P1 | pass | | |
| CHK-4 | Quantity above 10 refused with the limit message | negative | browser | RULE-qty-max | customer | case: 11 | data cases | P2 | pass | | |
| CHK-5 | Admin refunds a paid order | positive | browser | CAP-order-refund, ST-order-refund | admin | order-{{RUN_ID}} | RUN_ID cleanup | P1 | pass | blocked: needs a writable test account | |
| CHK-6 | Quantity of exactly 10 is accepted | positive | browser | RULE-qty-max | customer | case: 10 | data cases | P2 | pass | | |
| CHK-7 | Refund above the paid amount refused | negative | browser | CAP-order-refund | admin | order-{{RUN_ID}} | RUN_ID cleanup | P2 | pass | blocked: needs a writable test account | |
| CHK-8 | Order API refuses a request without a token | negative | API | CAP-order-cancel | — (no auth) | — | API test, status + error body | P2 | pass | | |
| FLW-1 | Order placed in Storefront shows in Back office | positive | browser | HOF-1 | customer, then staff | order-{{RUN_ID}} | flow, RUN_ID cleanup | P1 | pass | | |
| FLW-2 | Order cancelled in Storefront can't be shipped in Back office | negative | browser | HOF-1 | customer, then staff | order-{{RUN_ID}} | flow, RUN_ID cleanup | P2 | pass | | |

Kind is `positive` or `negative`. Type is `browser` (a check or flow through the pages) or `API` (an API test of
request steps, built with sia-mcp-api-testing): an app with an HTTP API gets API rows for its contract (status, body,
errors, auth) next to the browser rows for what people do. Every `CAP-`, form, `RULE-`, `ST-` transition and `HOF-` has at least one row
of each kind; a negative that truly does not apply is still a row, with Coverage `n/a: <why>`. A negative's
expected result quotes the refusal message seen (never invented), or is `[UNVERIFIED]`.

Coverage is a test or flow id, or `blocked: <reason>`, `known bug: <bug id>`, `n/a: <why not end-user testable>`.
An empty cell means not done.

## Changes

| Date | Change |
|---|---|
| <YYYY-MM-DD> | First model. |
````

## Rules for the file

- One file. If it passes ~600 lines, split per area (`.sia/system-model-billing.md`) and keep the summary,
  roles and check plan in the main file.
- IDs are slugs (`CAP-order-cancel`) or numbers (`REQ-7` keeps the requirement's own numbering when it has one).
  Never reuse or renumber; mark removed items `Removed <date>`.
- Mermaid must render: quote labels with spaces or punctuation (`A["Order (paid)"]`), no `end` as a node id.
