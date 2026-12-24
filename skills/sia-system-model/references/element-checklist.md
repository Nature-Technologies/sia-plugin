# Element test-design checklist

Every element in the crawl inventory gets **fixed test cases for its type**: the cases a senior QA writes for a text
field, a select, an upload, a table, a dialog and so on. The cases come mechanically from `list_ui_elements` (`kind`,
`risk`, `revealLabel`, `traits`) and `get_crawl` (`resources`), so nothing depends on what you happen to think of.
They become `ELM-` plan rows, next to the `CAP-`, `RULE-` and `ST-` rows, under the same positive / negative, quoting
and `[UNVERIFIED]` rules (sia-system-model step 5).

## 1. Which checklist

Take the **first** row that matches. `traits` keys are described in `list_ui_elements` (absent on elements crawled
before #112: then `observe` the element once and read the same facts from the snapshot; never guess them).

| Inventory `kind` | When | Checklist |
|---|---|---|
| `button` / `menuitem` / `link` / `checkbox` / `switch` / `radio` / `select` / `combobox` / `slider` / `tab` / `option` | risk `write` or `destructive` (a GET "Delete" link, an auto-saving switch) | side-effect action |
| `file` | always | upload |
| `input` / `textarea` | `inputType` search, or the field filters a list on the same screen | table (search) |
| `input` / `textarea` | `inputType` email, url, tel | formatted text |
| `input` / `textarea` | `inputType` number | number |
| `input` / `textarea` | `inputType` date, time, datetime-local, month, week | date |
| `input` / `textarea` | `inputType` password | password |
| `input` / `textarea` | any other `inputType` (text, textarea, none) | text |
| `select` / `combobox` / `radio` / `checkbox` / `switch` / `slider` | the control filters a list on the same screen (no `inForm`, a table on the screen) | table (filter) |
| `select` / `combobox` / `radio` / `checkbox` / `switch` / `slider` | otherwise | choice |
| `option` | always | choice (it belongs to the select or combobox its `revealLabel` goes through) |
| `button` / `menuitem` | `sortable` or `pagination` | table |
| `button` / `menuitem` | other elements' `revealLabel` goes through it and they have `inDialog` | dialog |
| `button` / `menuitem` | `inTable` (a row action that only opens a menu or a page) | table (row action) |
| `button` / `menuitem` | otherwise | plain action |
| `link` | `pagination` | table |
| `link` | risk `external` | external link |
| `link` | otherwise | link |
| `tab` | always | tab |
| `other` | always | other |

Then the **groups** built from several elements on one screen:
- **table**: its sortable headers, pagination, search field, filters and row actions;
- **dialog**: its opener, plus every element whose `revealLabel` goes through that opener and has `inDialog`;
- **form**: the fields with `inForm` plus their submit button;
- **messages**: every toast, inline error, confirmation or banner that a form, dialog or side-effect action shows.
  These are not inventory rows; each one is a companion of the control that triggers it.

## 2. Cases per checklist

Columns:
- **Case**: the case code, used in the row id.
- **Kind**: positive or negative.
- **Technique**: see §3.
- **Build**:
  - *data case*: a `set_test_data_case` on the group's check, not a check of its own;
  - *step*: an assert inside another row's check;
  - *check*: a check of its own.
- **n/a when**: the only reasons the row may be marked `n/a: <why>`.

### text

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| valid | positive | equivalence | the form's valid check | never |
| required-empty | negative | boundary | data case on the form's negative check | not `required` (then `empty-ok`, positive, data case) |
| max-length | positive | boundary | data case: exactly `maxLength` chars | no `maxLength` and none observed |
| over-max | negative | boundary | data case: `maxLength + 1` (refused or cut, as observed) | no `maxLength` and none observed |
| under-min | negative | boundary | data case: `minLength - 1` | no `minLength` |
| format | negative | equivalence | data case: a value breaking `pattern` | no `pattern` and no rule observed |
| whitespace | negative | error guessing | data case: only spaces (refused, or trimmed as observed) | `readonly` trait, or read-only as observed |
| special-chars | positive | error guessing | data case: `O'Brien & <b>Co</b> ü 😀` shown back exactly as typed | `readonly` trait, or read-only as observed |
| paste | positive | error guessing | step: paste a valid value (`type` with the whole value) | `readonly` trait, or read-only as observed |

### formatted text

Email, url and tel fields.

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| valid | positive | equivalence | the form's valid check | never |
| required-empty | negative | boundary | data case | not `required` (then `empty-ok`, positive) |
| wrong-format | negative | equivalence | data cases: one per invalid class (`a@`, `@b.com`, `no-at`) | never |
| max-length | positive | boundary | data case | no `maxLength` |
| over-max | negative | boundary | data case | no `maxLength` |
| whitespace | negative | error guessing | data case: leading and trailing spaces | `readonly` trait, or read-only as observed |

### number

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| valid | positive | equivalence | the form's valid check | never |
| required-empty | negative | boundary | data case | not `required` |
| at-min | positive | boundary | data case: `min` | no `min` |
| below-min | negative | boundary | data case: `min - step` (or `min - 1`) | no `min` |
| at-max | positive | boundary | data case: `max` | no `max` |
| above-max | negative | boundary | data case: `max + step` (or `max + 1`) | no `max` |
| off-step | negative | boundary | data case: a value between two steps | no `step` |
| not-a-number | negative | equivalence | data case: `abc` | never |

### date

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| valid | positive | equivalence | the form's valid check | never |
| required-empty | negative | boundary | data case | not `required` |
| at-min | positive | boundary | data case | no `min` |
| before-min | negative | boundary | data case: one day before `min` | no `min` |
| at-max | positive | boundary | data case | no `max` |
| after-max | negative | boundary | data case | no `max` |
| impossible | negative | equivalence | data case: `2026-02-30` | the picker cannot take typed text (as observed) |

### password

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| masked | positive | — | step: the field shows a mask; never assert the value | never |
| required-empty | negative | boundary | data case | not `required` |
| at-min | positive | boundary | data case (value from a `{{VAR}}`, never written) | no `minLength` |
| under-min | negative | boundary | data case | no `minLength` |
| confirm-mismatch | negative | equivalence | data case | there is no confirm field |

### choice

Select, combobox, radio, checkbox, switch, slider and option.

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| default | positive | — | step: the preselected value shown | never |
| each-option | positive | equivalence | data cases: every option; more than 5 options: default, first, last and any option that changes another field | never |
| required-empty | negative | boundary | data case: nothing chosen | not `required` and nothing observed |
| dependent | positive | state transition | step: choosing it shows, hides or changes the field it drives | no field changes (as observed) |
| no-match | negative | equivalence | data case: typed text with no match shows no option and cannot be saved | not a combobox |
| toggle-back | negative | state transition | step: undoing the choice (uncheck, switch off) restores what it changed | radio, select, slider |
| limits | negative | boundary | data case: the slider stops at `min` and at `max` | not a slider |

An `option` element has no rows of its own: it is covered by its select's or combobox's `each-option` row.

### upload

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| allowed-type | positive | equivalence | the form's valid check, with a file uploaded to the check (`upload_api_file`) | never |
| wrong-type | negative | equivalence | data case: a file outside `accept` | no `accept` and no rule observed |
| too-large | negative | boundary | data case | no size limit observed or documented |
| empty-file | negative | boundary | data case: a 0-byte file | never |
| several | positive | equivalence | check: two file ids in the step's `files` | not `multiple` |
| remove | negative | state transition | step: removing the chosen file leaves nothing to upload | the UI has no remove control (as observed) |

For a data case to pick the file, the upload step has `value: "{{UPLOAD_FILE}}"` and no `files`; each case's
`UPLOAD_FILE` is a file id uploaded to this check ("Upload steps" in `sia-mcp-website-testing`'s
`tool-reference.md`). `empty-file` is `blocked:` the file store refuses a 0-byte file.

### table

The search field, filters, sortable headers, pagination and row actions of one screen.

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| sort-`<column>` | positive | — | check: ascending, then descending, for each `sortable` header | no sortable header |
| filter-`<name>` | positive | equivalence | data cases: one per filter value (choice rules for the values) | no filter |
| filters-pairwise | positive | pairwise | data cases: a pairwise set over the filters (not every combination) | fewer than 3 filters |
| search-hit | positive | equivalence | check: a term that matches, only matching rows shown | no search field |
| search-none | negative | equivalence | data case: a term with no match shows the empty state | no search field |
| next-page | positive | — | check: `pagination` shows different rows | no pagination |
| last-page | negative | boundary | step: on the last page, Next is disabled or gone | no pagination |
| empty-state | negative | equivalence | step: filters that match nothing show the empty-state message | never |
| row-action-`<name>` | positive | — | the row action's own checklist (side-effect action, dialog, link) | never |

### dialog

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| open | positive | — | step: the opener shows the dialog with its heading | never |
| submit | positive | — | the dialog's valid check | the dialog has no submit |
| invalid-submit | negative | equivalence | data case: an invalid value keeps the dialog open with the message | no field |
| cancel | negative | — | check: Cancel closes it and nothing is saved | no Cancel control |
| escape | negative | — | step: Esc closes it and nothing is saved | never |
| close-x | negative | — | step: ✕ closes it and nothing is saved | no ✕ control |
| focus-returns | positive | — | step: after closing, focus is back on the opener | never |

### form

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| valid-submit | positive | equivalence | check: every field valid; carries the fields' positive data cases | never |
| invalid-submit | negative | equivalence | check: carries the fields' negative data cases, one per row. It is the required-field check of step 5's Form row | never |
| disabled-when-invalid | negative | — | step: the submit is disabled, or refuses, while a required field is empty | the submit is always enabled and refuses on click (then covered by `invalid-submit`) |
| leave-unsaved | negative | — | check: back or Cancel without saving leaves the data unchanged | the form saves on every change (as observed) |

### side-effect action

Any control §1 sends here: risk `write` or `destructive`. That is a button or menu item, or a link, toggle (checkbox,
switch, radio), select, combobox, slider, tab or option that saves on change. For a control that saves on change,
`does-it` is: change it, reload, assert the saved state, then set it back in the same check.

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| does-it | positive | — | check: creates or changes its own `…-{{RUN_ID}}` item, asserts the outcome, deletes it (§5). A form's submit button: this is the form's `valid-submit` check (one check, both rows) | `blocked` (§5) |
| double-click | negative | error guessing | check: a double click makes exactly one item | `destructive` (then `confirm-cancel`); a control that saves on change (then `toggle-back`) |
| toggle-back | negative | state transition | step in `does-it`: setting it back restores the saved state after reload | not a control that saves on change |
| confirm-cancel | negative | — | check: cancelling the confirmation keeps the item | a control that saves on change and can be set back in place (`toggle-back` covers it); otherwise, no confirmation observed (then a `RULE-` question for the user) |
| denied-role | negative | — | the matrix's denied-role row | no role is denied |

### plain action

A read-only button or menu item.

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| does-it | positive | — | step: the outcome its name promises (opens, expands, copies, refreshes) | never |
| repeat | negative | error guessing | step: a second click leaves the page correct (no duplicate panel, no error) | the first click navigates away |

### link

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| target | positive | — | step: opens `navigatesTo` (and a new tab when `newTab`) | never |
| denied-role | negative | — | the matrix's denied-role row | no role is denied |

When no role is denied, mark `denied-role` `n/a: no role denied; broken links are found by health checks (#111)`.

### external link

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| target | positive | — | step: opens the expected host (`switch_to_new_tab` when `newTab`) | never |
| stays | negative | — | step: the app's own tab is unchanged | it opens in the same tab |

### tab

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| shows-panel | positive | — | step: selecting it shows its panel's content | never |
| hides-other | negative | state transition | step: the previous tab's content is no longer shown | never |

### messages

Companions of a form, dialog or side-effect action. Give them their own `ELM-` id.

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| exact-text | positive | — | step: the success message, quoted exactly as observed | the action shows no message (as observed) |
| error-text | negative | — | step: the refusal message, quoted exactly as observed | the action never refuses |
| goes-away | positive | — | step: it disappears, or its dismiss control removes it | it is a permanent page text |

### other

| Case | Kind | Technique | Build | n/a when |
|---|---|---|---|---|
| identify | positive | — | `observe` it: if it acts like a known kind, use that kind's checklist instead | never |
| identify-negative | negative | — | as `identify` | it turned out not to be interactive: then both rows are `n/a: not a control (observed)` |

## 3. Techniques

- **Equivalence classes**: one representative per class of input that the app treats the same way, valid and
  invalid.
- **Boundary values**: the value at a limit (positive) and the value just past it (negative). Limits come only from
  `traits`, an observed message, code or a document.
- **Pairwise**: with 3 or more filters, a set of combinations in which every pair of values appears once. Never
  every combination.
- **State transition**: the control's effect depends on, or changes, a state. Link the `ST-` rows; screen × state is
  its own plan section.
- **Error guessing**: whitespace, special characters, paste, double click: the inputs that commonly break things.

## 4. Rows, ids and size

- **Ids.** Give each element or group an id `ELM-<n>`; each case is the row `ELM-<n>.<case>` (for example
  `ELM-7.required-empty`). The row's Covers column holds the element's fingerprint (or the group's fingerprints), its
  `EL-` row, and the `RULE-` / `CAP-` it tests.
- **`EL-` rows.** Fold an element's `EL-` row into its positive `ELM-` row (same check); never drop it.
- **One check, many cases.** Rows with Build *data case* share one check. Their Coverage is that check's id, and the
  Data / cases column names the case. A form is usually two checks: `valid-submit` with its positive cases, and
  `invalid-submit` with its negative cases.
- **The same control twice.**
  - An element identical on several screens (same kind, name, `traits.navigatesTo`, and `revealLabel` after its
    first ` → `) gets its rows once, on the first screen in inventory order. Its copies get one row each,
    `n/a: same control as ELM-<n>`.
  - A row action seen in several table rows (`row 1`, `row 2` in `revealLabel`) gets its rows for row 1. The other
    rows get `n/a: same row action as ELM-<n>`.
  - A copy still has its own fingerprint, so its `EL-` row still needs a check (the done rule counts it): add one step
    on the copy to ELM-<n>'s check (open row 2's ⋮, click the link on the other screen), or exclude it with
    `set_element_exclusion(elementId, "same control as <fingerprint>")`. The same holds for `option` elements:
    the `each-option` data cases touch them.
- **No traits, nothing observed.** A boundary or format case whose limit is unknown still gets its row, with
  `[UNVERIFIED] limit`. The build agent observes it; if there is no limit, the row becomes `n/a: no limit (observed)`.

## 5. Test data lifecycle

The server checks all of this (#111). The plan follows it so that no check fights it.

- **Own data.** A check that creates data:
  - creates its own item named `…-{{RUN_ID}}`;
  - acts only on that item;
  - deletes it at the end of the same check (`retryCount: 0`).

  It never edits or deletes data that existed before the run. Repeated runs must leave nothing behind.
- **Delete pairing.** Look up the action's resource in `get_crawl` `resources`:
  - `hasDelete: true`: plan it normally, with the delete as its last steps.
  - `hasDelete: false`: do not plan an automated creating check. Its rows get Coverage
    `blocked: creates data that can't be cleaned up: needs a write-enabled environment and the user's OK`. List them
    at the checkpoint.
  - No resource for the action (the crawl saw no blocked write for it): plan it with `[UNVERIFIED] delete`. The build
    agent looks for the delete control. With none, the row gets the `blocked` Coverage above. It is never built
    without a delete.
- **Leftover data.** After a draft's runs, read `get_test`. A non-null `leftData`
  (`{ runId, at, resources: [{ resource, creates }] }`) means the check's latest run that wrote data created items
  and did not delete them. Such a draft is **not promoted**: fix its cleanup and run it again. `leftData` is always
  `null` while the server's health-checks flag is off. Then the check's own delete steps and their asserts are the
  proof of cleanup. `get_health` `dataLeftInApp` lines are follow-ups.
- A destructive case acts on an item the same check created, or on a seeded fixture item kept for that check (as in
  step 5), never on shared data.

## 6. Ready for the checkpoint

The checklist rows are complete when:
- every element in the inventory belongs to a checklist (§1);
- every case of that checklist is a row, either planned or `n/a: <why>` using one of that case's *n/a when* reasons;
- every element has at least one positive row and one negative row, or `n/a: <why>`. For an element in a group
  (table, dialog, form), the group's rows count: a sort header needs no negative of its own when the table has one.

A plan missing a row is not ready for the checkpoint: add the row before showing the plan. An `ELM-` row with an
empty Coverage cell blocks done, like any other row.
