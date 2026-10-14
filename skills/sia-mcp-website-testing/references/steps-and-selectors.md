# Steps, selectors and variables

## Step shape

```json
{ "action": "click", "selector": "page.getByRole('button', { name: 'Save' })",
  "value": "…", "expected": "…", "options": { "exact": true, "not": false, "nth": 0, "timeout": 10000 } }
```

## Actions

| Action | selector | value | expected | Notes |
|---|---|---|---|---|
| `goto` | – | URL | – | First step of most checks |
| `click` | ✓ | – | – | |
| `fill` | ✓ | text | – | Clears then types |
| `press` | ✓ | key (`Enter`) | – | Key on an element |
| `keyboardPress` | – | key | – | Key on the page |
| `selectOption` | ✓ | option value/label | – | `<select>` |
| `upload` | ✓ | fixture id | – | `list_fixtures` |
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

A step whose variable is undefined at run time fails before acting. Secret values are masked as `***` in
results, errors and traces.
