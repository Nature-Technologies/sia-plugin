# Model-agent brief

The exact brief the orchestrator gives each per-app model sub-agent (phase 1). Fill every `<...>`; copy the rest
word for word. One brief per app. The orchestrator runs at most 3 model agents at a time: their
read-only recordings share the backend's 5 recording slots.

Hosts without a sub-agent tool: the orchestrator works through the same brief itself, one app after another, and
keeps only the return lines.

## Template

````markdown
# Model: <app name>

## Goal

Model one app for end-user testing, with the skill sia-system-model, steps 1–5 only. Write one file and return
one line. Nothing else.

## Inputs

- App: <app name> · slug `<app-slug>` (lowercase, hyphens, e.g. `admin`, `dealer`, `client`)
- SIA project: <projectId> · environment <environmentId> (variable names: <BASE_URL, ...>)
- Code: <repo path, or "none"> · Requirements: <documents, or "none"> · Live site: <start URL variable, or "none">
- Already covered (from `.sia/triage.md`): <passing checks with test ids, or "none">
- Crawl: <"allowed" (the user agreed, or the environment is not production) / "not allowed">

## Rules

1. Write **only** `.sia/system-model-<app-slug>.md`, in the format of sia-system-model's
   `references/model-template.md`. Do not write or change `.sia/system-model.md` or any other file.
2. Follow sia-system-model **steps 1–5 only**: scope, extract, reconcile, draw, derive the check plan. Leave every
   Coverage cell empty, except rows already covered by a passing check listed above (put its test id).
   **Model every screen and capability in depth**: this overrides sia-system-model's advice to keep a large
   system shallow. List anything you could not reach (a screen, a role, a state) as `[UNVERIFIED]` under "Gaps
   and questions".
3. **No user review**: do not ask the user anything. Open questions go in the file's "Gaps and questions"
   (Assumed, Conflict, `[UNVERIFIED]`).
4. **No SIA writes** (except the crawl in rule 5): no `update_app`, `update_product`, `create_app`, `create_product`, no environments,
   identities, checks, flows, suites or schedules. A read-only recording to observe pages is allowed: start it
   with `parallel: true`, pass its `recordingId` on every call, and finish it without saving. On a 429 "Too many
   active recording sessions", wait the `Retry-After` time and try again; never give up on the app for this.
5. **Crawl only as the input says.** With "Crawl: allowed", step 2 may use `crawl_app`, `get_crawl` and
   `list_ui_elements` (once per role, no `allowPosts`). Otherwise use `observe`, and under "Gaps and questions"
   write `[UNVERIFIED]: crawl needs the user's OK` for "not allowed", or `[UNVERIFIED]: crawler not enabled on
   the server, explored with observe` when the tool says the crawler is not enabled. A `get_crawl` `hint` asking for `allowPosts`: never add them; list the endpoints there as a question.
6. **No building**: do not write or run checks.
7. **Prefix every id with the app slug** so merging never collides: `ROLE-<app-slug>-…`, `SCR-<app-slug>-2`,
   `CAP-<app-slug>-…`, `CHK-<app-slug>-3`, `DATA-<app-slug>-1`, and so on for every element. Hand-offs to other
   apps: note them under "Gaps and questions" as candidate hand-offs; the product pass writes the `HOF-` rows.
8. Never make things up; never copy secret values (variable names only). Every `DATA-` row has May write `no`.
9. **Do not start sub-agents.**

## Return format

One line, nothing else:

```
.sia/system-model-<app-slug>.md | ROLE n | ENT n | SCR n | CAP n | ST n | RULE n | EXT n | DATA n | CHK n | questions n
```
````

## The product pass (after all model agents return)

The orchestrator, or one sub-agent with this section as its brief, merges the per-app files into
`.sia/system-model.md`:
- If `.sia/system-model.md` already exists, extend it: match each element to one already there and keep its id
  and Coverage; add only new elements; never renumber.
- Copy each app's sections in, under the app's name. The ids already carry the app slug.
- Write the `HOF-` hand-offs (from the candidate hand-offs and the code), at least one positive and one negative `FLW-` row each (or a negative with `n/a: <why>`), and the merged
  `DATA-` test-data plan.
- The merged check plan, with its Coverage cells, lives in `.sia/system-model.md`. Work-package briefs and
  `.sia/coverage.md` read it from there.
- Return one line: `.sia/system-model.md | HOF n | FLW n | CHK n | DATA n | questions n`.
