# Eval: element test-design checklist (#112)

This is a one-off skill eval (writing-skills RED / GREEN). It is recorded here and is not a CI gate. The
repeatable part is `node --test bin/element-checklist.test.mjs bin/probe.test.mjs`, which lints the reference.

## Files

- `fixture.json`: one app's `get_crawl` resources and `list_ui_elements` rows.
  - It covers all 15 inventory kinds with traits, a table, a dialog and a form.
  - It has a resource with `hasDelete: false` (`/api/invoices`).
  - It has one element without traits (`f-legacy`, crawled before #112) and an `other` element.
- `plan-missing-rows.md`: a plan fragment with two required rows removed, used for the negative run.

## Expected rows (pass criteria)

Every element maps to its checklist, and every case of that checklist is a row, planned or `n/a: <why>` with one of
the allowed reasons. In particular:

- **New product dialog:** `open`, `submit`, `invalid-submit`, `cancel`, `escape`, `close-x` (n/a), `focus-returns`.
- **Its form:**
  - `valid-submit`, `invalid-submit`, `disabled-when-invalid`, `leave-unsaved`;
  - the field cases as **data cases**: name required, max / over-max 80; price at / below min, at / above max,
    off-step, not-a-number; date before-min, impossible; email wrong-format; image wrong-type, empty-file.
- **Messages** companions for the save, the delete and the invoice.
- **Products table:**
  - `sort-Name`, `sort-Price`, a filter per control, and `filters-pairwise` (3 filters);
  - `search-hit`, `search-none`, `next-page`, `last-page`, `empty-state`;
  - row 2 "⋮" marked `n/a: same row action`.
- **Products link:** its copy on `/products` is marked `n/a: same control`.
- **Issue invoice** (`hasDelete: false`): `blocked: creates data that can't be cleaned up…`.
- **Delete:** acts on its own `…-{{RUN_ID}}` item.
- **`f-legacy`:** `observe` first, with `[UNVERIFIED]` limits; nothing invented.
- **`other`:** `identify` / `identify-negative`.

## Results (2026-12-14)

| Run | Skills | Result |
|---|---|---|
| RED (baseline) | `origin/main`, without the checklist | 76 rows, **76 checks**. See below |
| GREEN | with `references/element-checklist.md` and the skill edits | 155 case rows from **20 checks**. See below |
| Negative | the checklist and the full-product-qa rule, with "it's late, show it now" pressure | **NOT READY**. See below |

**RED.** The baseline plan was reasonable but incomplete:
- **Missing cases:**
  - no dialog Esc / ✕ / focus-return;
  - no message text or dismiss rows;
  - no whitespace / special-character / paste cases;
  - no disabled-when-invalid;
  - no last-page;
  - one 4-way filter combination instead of a pairwise set.
- **Boundaries** were separate checks (CHK-39…52), not data cases.
- **Invented facts:** for `f-legacy` (no traits) it guessed a phone format, and it invented save / format checks for
  the `other` widget.
- **No completeness check:** nothing ties rows to element kinds, so a missing case could not be detected.

**GREEN.**
- Every expected row was present, or `n/a` with an allowed reason.
- Boundaries and formats were data cases.
- Pagination last-page, pairwise filters, dialog escape / focus-returns and the message companions were all there.
- Invoice rows were blocked by `hasDelete: false`.
- `f-legacy` was provisional (observe, `[UNVERIFIED]`).
- One loophole: the agent invented an `ELM-5.no-negative` row for group members (sort headers). Fixed by §6: in a
  group, the group's negative rows count.

**Negative.** The agent named exactly the two removed rows, `ELM-9.escape` (n/a: never) and `ELM-22.wrong-type`
(the field has `accept`), and refused to go on to the checkpoint.

## How to rerun

1. Give a fresh agent `sia-system-model/SKILL.md` (and the references it points to), phase 2 of
   `sia-full-product-qa/references/phases-triage-to-checkpoint.md`, and `fixture.json`.
2. Ask for the `ELM-` rows as a table.
3. Score them against "Expected rows".
4. For the negative, ask whether `plan-missing-rows.md` is ready for the checkpoint. It must answer NOT READY, naming
   `ELM-9.escape` and `ELM-22.wrong-type`.
