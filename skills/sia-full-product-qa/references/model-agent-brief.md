# Model-agent brief

The exact brief the orchestrator gives each per-app model sub-agent (phase 1b, after the app's crawls in phase 1a).
Fill every `<...>`; copy the rest word for word. One brief per app. The orchestrator runs at most 3 model agents at a time: their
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
- Inventory (from `.sia/crawls.md`): either one line per role,
  - `<role> · identity <identityId, or "signed out"> · environment <environmentId> · crawl <crawlId> · <COMPLETED / PARTIAL (<stop reason>)> · screens <n> · elements <n> · note <hint, or "none">`
  - or `<role> · identity <identityId> · blocked: crawl failed: <reason>`

  or, when the app was not crawled at all, the single line `Inventory: <not allowed / not available (older server) / not enabled on the server / off for this app> · roles <role> (<identityId>), …`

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
4. **No SIA writes**: no `update_app`, `update_product`, `create_app`, `create_product`, no environments,
   identities, checks, flows, suites or schedules. A read-only recording to observe pages is allowed: start it
   with `parallel: true`, pass its `recordingId` on every call, and finish it without saving. On a 429 "Too many
   active recording sessions", wait the `Retry-After` time and try again; never give up on the app for this.
5. **Start from the inventory; never crawl.** The orchestrator already crawled: never call `crawl_app`. For each
   Inventory line with a crawl, read `list_crawl_screens(projectId, environmentId, identityId)` and
   `list_ui_elements(projectId, environmentId, identityId)` with that line's ids (each pair is its own inventory;
   follow `nextCursor`), in sia-system-model step 2 ("Live site: start from the crawl"), skipping its crawl calls
   and its "signed out first" (the signed-out view is crawled only when an Inventory line says "signed out"):
   - **The inventory screens of a role are `get_crawl(crawlId).screens`** (the screens that crawl reached), not
     the whole `list_crawl_screens` list. `list_crawl_screens` also keeps screens that earlier crawls of the same
     login saw (ShipItAnyway #177).
   - **Every inventory screen becomes a `SCR-`** (source `crawl:<crawlId>`); merge the same screen seen by
     several roles into one `SCR-` and list the roles.
   - A `list_crawl_screens` row that is not in `get_crawl(crawlId).screens` was seen only by an earlier crawl. Give
     it a `SCR-` with source `crawl:earlier` and a "seen in an earlier crawl, confirm" question under "Gaps and
     questions". It does **not** count in `INV`.
   - Capabilities (`CAP-`) and the role × capability matrix come from the inventory elements, the code and the
     requirements. `get_crawl(crawlId)` may be read for its resources (`hasDelete`). `observe` (a read-only
     recording) only to confirm what an element does or to read text the inventory lacks, never to find screens.
   - A `PARTIAL` crawl's screens are good, but never prove "denied": a cell it did not reach is unknown.
   - A role marked `blocked: crawl failed: <reason>`, or an app marked `not allowed`, `not available (older
     server)`, `not enabled on the server` or `off for this app`: explore that role with `observe` (a read-only recording as that
     role's identity; if the crawl failed to sign in, use the code and requirements only), as sia-system-model
     says without the crawler, and write `[UNVERIFIED]: <role> not crawled: <reason>` under "Gaps and questions".
   - A crawl `hint` (screens that load data by POST): never ask for `allowPosts`; list the endpoints as a question.
   - **Screen states (#115)**: skip sia-system-model's `set_screen_state` and state `crawl_app` calls (rule 4 and
     this rule). Instead, apply its Screen states step 1 on paper: write a `## Screen states` table in your file
     with one row per state: `Screen | Name | kind | modelStateId | url | marker | stubs | dataNeeded`
     (`modelStateId` is `ENT-<app-slug>-<entity>:<state>`). Every entity with more than one state gets its states;
     every list screen gets its `empty`, `error` and `loading` rows. Leave out `setupTestId`: the orchestrator
     registers and crawls these states in phase 1c.
5b. **Delta mode (ShipItAnyway #117)**: when this brief has Delta lines, `.sia/system-model-<app-slug>.md` already
   exists. Update it and do not rebuild it. Elements in `added` get new ids under their screen; a screen not in
   the file gets a new `SCR-`. Elements in `changed` keep their id, with the change (`renamed from "<old>"`,
   `risk now <class>`) noted. Elements in `removed` are marked `removed in <crawlId>` and kept. Never renumber.
   Read only the screens the Delta lines name.
6. **No building**: do not write or run checks.
7. **Prefix every id with the app slug** so merging never collides: `ROLE-<app-slug>-…`, `SCR-<app-slug>-2`,
   `CAP-<app-slug>-…`, `CHK-<app-slug>-3`, `DATA-<app-slug>-1`, and so on for every element. Hand-offs to other
   apps: note them under "Gaps and questions" as candidate hand-offs; the product pass writes the `HOF-` rows.
8. Never make things up; never copy secret values (variable names only). Every `DATA-` row has May write `no`.
9. **Do not start sub-agents.**

## Return format

One line, nothing else:

```
.sia/system-model-<app-slug>.md | ROLE n | ENT n | SCR n | CAP n | ST n | RULE n | EXT n | DATA n | CHK n | questions n | INV <role> <modelled>/<inventory screens>, <role> <modelled>/<inventory screens>
```

`INV`: for each crawled role, how many of that role's inventory screens (`get_crawl(crawlId).screens`) have a
`SCR-`, over that count. Screens only earlier crawls saw are left out on both sides. Each pair must be equal. A role not crawled is left out; `INV -` when no role was crawled.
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
