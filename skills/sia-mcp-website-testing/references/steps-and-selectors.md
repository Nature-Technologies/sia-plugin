# Steps, selectors and variables

## Step shape

```json
{ "action": "click", "selector": "page.getByRole('button', { name: 'Save' })",
  "value": "…", "expected": "…", "options": { "exact": true, "not": false, "nth": 0, "timeout": 10000 },
  "title": "Save the form", "description": "…", "expectedResult": "…" }
```

`title` (≤ 200), `description` and `expectedResult` (≤ 2000) are read by people only; the worker ignores them.
Write them so a tester who has never seen the page can follow them.

**Every recording call carries them.** `navigate`, `click`, `type`, `select`, `upload`, `assert`, `wait`,
`switch_to_new_tab`, `switch_to_tab`, `close_tab`, `save_value` and `switch_session` take `title` (**required**:
the call is refused without it) and `description` (write one). `insert` and `replace` ops need a `title` too.
Steps you do not record get a generated title: the start page ("Open the start page"), a flow recording's first
switch ("Start as <login> in <app>") and a popup follow-up ("Switch to the new tab").

```
click("page.getByRole('button', { name: 'Sign in' })", title="Click Sign in", description="Submits the login form")
```

### Good titles: verb + thing

| Step | Title |
|---|---|
| `goto` the settings URL | Open the Settings page |
| `fill` the email box | Enter the admin email |
| `click` Sign in | Click Sign in |
| `assertText` on the total | Check the order total |
| `waitForURL` `/dashboard` | Wait for the dashboard |

Bad: "Click button", "Fill #email", "Step 4", "Assert". Name what the user sees ("Sign in", "Email"), not the
selector. Never put a secret or a literal password in a title or description; `{{VAR}}` names are fine.

### Changing the words only

`update_test` / `update_flow` op `describe` sets `title`, `description` or `expectedResult` of one step and
never touches its selector or value:

```json
{ "op": "describe", "index": 3, "title": "Check the order total", "description": "The total shows 42.00" }
```

`index` is 0-based (as in `get_test`); messages show both: it refuses a field that already has text ("Step 4
(index 3) already has a title; pass overwrite: true to replace it").
Add `overwrite: true` only when the user asked you to rewrite that item. Fill only what is empty; leave a step
blank when you cannot say what it is for, and report it.

## Actions

| Action | selector | value | expected | Notes |
|---|---|---|---|---|
| `goto` | – | URL | – | First step of most checks |
| `click` | ✓ | – | – | |
| `fill` | ✓ | text | – | Clears then types |
| `press` | ✓ | key (`Enter`) | – | Key on an element |
| `keyboardPress` | – | key | – | Key on the page |
| `selectOption` | ✓ | option value/label | – | `<select>` |
| `upload` | ✓ | only `{{VAR}}` | – | `files`: up to 20 file ids of this check or flow; or, with no `files`, `value: "{{VAR}}"` holding one file id (per data case); `options.uploadVia`: `input`, `chooser`, `drop` (unset: decided from the target). See "Upload steps" in `tool-reference.md` |
| `waitForSelector` | ✓ | – | – | Until visible |
| `waitForURL` | – | – | URL regex | `exact: true` for literal |
| `assertVisible` / `assertHidden` | ✓ | – | – | |
| `assertText` | ✓ | – | text | Substring unless `exact` |
| `assertValue` | ✓ | – | input value | |
| `assertChecked` / `assertEnabled` | ✓ | – | – | `not: true` = unchecked / disabled |
| `assertCount` | ✓ | – | number | |
| `assertAttribute` | ✓ | attribute name | value regex | |
| `assertURL` / `assertTitle` | – | – | regex | `exact: true` for literal |
| `durableWait` | – | `15m` / `2h` / `3d` | – | Suspends the run |
| `waitForSignal` | – | signal name | – | `options.within` (default 24h, max 7d) |
| `switchToNewTab` / `switchToTab` / `closeTab` | – | tab index (`switchToTab`) | – | Recorded by the tab tools; `switchToNewTab` takes `options.urlMatch` |
| `saveValue` | ✓ (not for `url`) | variable name | – | `options.source` text, value, attribute or url; `options.attribute` with attribute. Later steps use `{{name}}` |
| `manual` | – | – | – | Done by a person. `title` required; no selector, value, expected, frame or options. Optional `manual` settings. See `manual-and-hybrid.md` |

`expected` must not be empty ("Expected value is required").

## Options matrix

| Option | Allowed on |
|---|---|
| `nth` (0-based) | click, fill, press, selectOption, waitForSelector, assertVisible/Hidden/Text/Value/Checked/Attribute/Enabled |
| `exact` | assertText, assertURL, assertTitle, assertAttribute, waitForURL |
| `timeout` (ms, ≤ 120000) | click, fill, press, selectOption, waitForSelector, waitForURL, every assert* |
| `not` | assert* |
| `within` | waitForSignal |

Options on the wrong action are rejected when saving.

## Selector grammar

Only these forms are accepted (anything else is rejected as an unsafe locator):

```
page.getByRole('button', { name: 'Save' })
page.getByRole('link', { name: 'Docs', exact: true })
page.getByText('Welcome back')
page.getByLabel('Email')
page.getByPlaceholder('Search')
page.getByTestId('save-btn')
page.getByTitle('Close')
page.getByAltText('Logo')
page.locator('css selector')
```

- **No chaining** in the string (`.first()`, `.nth(1)`, `.filter()`, `.locator()` after a getBy). Use
  `options.nth`, or CSS `>>` inside one `page.locator`:
  `page.locator('tr:has-text("order-{{RUN_ID}}") >> button:has-text("Delete")')`.
- **Names match as substrings** by default: `{ name: 'Dev' }` also matches "Developer settings". Add
  `exact: true` inside the options object when a run says the selector matched several elements.
- Prefer, in order: role + name → label → test id → placeholder/text → CSS. Avoid generated class names and
  positional CSS (`div:nth-child(3)`): they break on every redesign.
- Selectors may contain `{{VAR}}` (e.g. a row named `item-{{RUN_ID}}`).

## Variables

Resolved at run time in `selector`, `value` and `expected`:

| Variable | Source |
|---|---|
| `{{NAME}}` | Environment variable, then the run's data case (case wins) |
| `{{RUN_ID}}` | Unique per attempt: the run id, or `<id>-<n>` on retry n; same across a pause |
| `{{signal.<key>}}` | Data delivered by `resume_run` to a `waitForSignal` step; usable after it |
| `{{RESUME_URL}}` | A URL that resumes this run when requested; give it to an external system (webhook, email link) |
| `{{<name>}}` from `saveValue` | A value read from the page by an earlier `saveValue` step; treated as a secret |
| `{{manual.<key>}}` | A value a person entered at an earlier manual step (`manual.inputs`); usable after it |

A step whose variable is undefined at run time fails before acting. Secret values are masked as `***` in
results, errors and traces.
