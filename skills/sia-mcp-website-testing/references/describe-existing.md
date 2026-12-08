# Filling in text on existing checks, flows, apps and products

Run this pass whenever you start work in an app or product, and when the user asks to "describe", "document" or
"make readable" what exists. It needs no prompt: gaps you find are yours to fill, and you say so in the report.

**How much.** On a task about something else, fill the items the task touches plus at most 10 others, then list
the rest in the report and offer to continue: each save makes a new version of someone's check, and the real task
comes first. When the user asked for this pass ("describe everything"), there is no limit.

**No `find_missing_text`?** (a token without `checks:read`, or a server older than this skill): skip the scan and
fill gaps only in the checks and flows you open with `get_test` / `get_flow` for the task.

## The pass

1. **Scan.** `find_missing_text(projectId)` for an app, `find_missing_text(productId)` for a product (its flows
   and its apps' descriptions; the checks inside each app come from a scan of that app). Read-only. Items with
   nothing missing are omitted. Step indices are 0-based, as in `get_test` and the ops. Warnings show both ("Step 3 (index 2) has no
   title"): use the `index`.
2. **Read each item once, whole.** For every check or flow with gaps: `get_test` / `get_flow` once. Read the name,
   URL, every step, selector, value and assertion, then decide what the whole thing proves. Do not describe a
   step from its selector alone.
3. **One save per item.** One `update_test` / `update_flow` per check or flow, so it gets **one** version:
   - `goal` and `description`, only if they are empty (`missing` lists them);
   - one `describe` op per step you understood, with `title` and `description` (only the empty fields);
   - `changeNote`: `Added titles and descriptions`.
4. **Leave what you cannot honestly describe blank** (never invent intent). If you can describe a step but not
   title it, write the description only. List every blank step in the final report.
5. **Apps and products.** An empty description is written from the system model's `## Purpose` with `update_app`
   / `update_product`; no model yet: run the light pass of **sia-system-model** first. Never `overwrite` an
   existing description unless the user asked.
6. **Report.** Per item: id, what you added, the steps left blank (check id + step number) and why, and anything
   that needs an admin permission.

## Backfill expected results

Steps recorded before `expectedResult` existed have none. `find_missing_text` and save warnings flag them ("Step N
(index N-1) has no expected result") for `assert*`, `waitForURL`, `waitForSelector` and `manual` steps. Fill them
in the same single `update_test` / `update_flow` as the rest of the pass:

- Set `expectedResult` from the step's `expected` value, by kind:

  | Step | Wording |
  |---|---|
  | `assertText` / `assertValue` | `Shows the text "<expected>"` |
  | `assertURL` / `waitForURL` | `The page URL matches <expected>` |
  | `assertTitle` | `The page title is "<expected>"` |
  | `assertCount` | `<expected> matching items are shown` |
  | `assertVisible` / `assertHidden` / `assertEnabled` / `assertChecked`, no `expected` | Describe from the selector's visible name only if the step's title or description already names it; otherwise leave blank and list it |

  With `not: true`, invert the wording (`Does not show the text "<expected>"`, `The page URL does not match <expected>`).
- A step with nothing observed (no `expected`, nothing you read on the page): leave it blank and list it in the
  report (check id + step number). Never guess the text.
- Use `describe` ops only (`{ "op": "describe", "index": 4, "expectedResult": "Shows the text \"Order saved\"" }`),
  never `overwrite`: a non-empty `expectedResult` stays as the person wrote it.

## Example

`find_missing_text(projectId)` returns, for check `login-smoke`: `missing: ['goal','description']`, steps
`[{ index: 0, missing: ['title','description'] }, { index: 2, missing: ['title'] }, { index: 3, missing: ['title','description'] }]`.
After `get_test`, you understand steps 0 and 2 but step 3 is a bare `click` on `div.x7`:

```json
update_test(testId, changeNote="Added titles and descriptions",
  goal="Registered users can sign in and reach the dashboard",
  description="Opens the login page, signs in as the admin and checks the dashboard heading",
  ops=[
    { "op": "describe", "index": 0, "title": "Open the login page", "description": "Goes to {{BASE_URL}}/login" },
    { "op": "describe", "index": 2, "title": "Click Sign in" }
  ])
```

Step 3 stays blank and goes in the report: "login-smoke step 4: click on `div.x7`, purpose unclear".

## Rules

`goal` / `description` on `update_test` / `update_flow` are **not guarded**: they replace whatever is there. Send
them only when `get_test` / `get_flow` shows them empty (or the user asked for that item). Only `describe` ops
and `update_app` / `update_product` refuse non-empty text.

| Do | Do not |
|---|---|
| Fill empty fields only | Overwrite text a person wrote (`describe` refuses without `overwrite: true`; do not set it unless the user asked for that item) |
| One `update_*` per item | One call per step (a version each) |
| Read the whole check first | Title a step from its selector |
| Leave unclear steps blank and report them | Write a plausible title |
| Edited a check for another reason? Fill its empty text in that same save | Add a second save |

Each `update_*` result lists `warnings` for text still missing; those are the blanks to report.
`describe` changes text only: selectors, values and options are never touched, so it cannot break a check. If a
project requires step titles, the rule applies to new or changed steps only, never to a text-only edit.
