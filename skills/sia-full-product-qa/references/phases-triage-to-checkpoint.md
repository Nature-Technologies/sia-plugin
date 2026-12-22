# Phases 0–3: triage, crawl, model, plan, checkpoint

Part of the skill sia-full-product-qa: how to run phases 0 to 3 (including delta mode and screen states). The rules, the phase list and the done rule
are in its `SKILL.md`; they apply here too. `references/` below means this skill's `references/` folder.

**Phase 0.** Reuse what exists: environments, identities, suites, passing checks. A passing check that already
covers a plan row gets that row's Coverage in phase 2, not a new check. A known bug gets a `BUG-n` row in the
Bugs table of `.sia/triage.md` with the run id as evidence, and its check follows the known-bug end state. In a
fresh run the suites do not exist yet: record "move to Known bugs suite" as a pending action in
`.sia/triage.md` and do it in the suites step. Format: `references/coverage-report.md`.

**Delta mode (ShipItAnyway #117).** The user's wording decides. Use it when they ask to update coverage after a
release or a change ("what changed", "new release", "update the tests"); "full run" or "rebuild" (or "from scratch")
always runs the full pipeline. When they say neither, use delta mode if `.sia/system-model.md` already exists and the
apps were crawled before, and say so in your first message so they can ask for a full run instead. It needs
`recrawl_app` and `get_inventory_diff` in your tool list; without them, run the full pipeline. Delta mode runs every
phase, but only on what changed:
- **Phase 1a:** steps 1–3 of phase 1a still apply (no crawler, the production question for an `isProduction`
  environment, the roles to crawl and the signed-out rule), and so does step 2b. Then:
  - Re-crawl only rows with a `crawlId` and status `COMPLETED`, `PARTIAL` or `FAILED` in `.sia/crawls.md`, with
    `recrawl_app(projectId, environmentId, identityId, allowPosts: [])`. It repeats that scope's last crawl (start
    page, limits, include/exclude) in safe mode. The empty `allowPosts` keeps every earlier POST closed until the
    user says yes again, exactly as step 4 does; a `restore allowPosts: <list>` Note from an earlier checkpoint is
    passed as that list instead.
  - `not crawled` and `not allowed` rows are never re-crawled here: run steps 2–3 for them again, which may
    leave them as they are (a signed-out row of an app with identities stays `not crawled`).
  - Diff `list_identities` against the rows: a role with no row is new since the last run. Crawl it as in step 4
    (`crawl_app`); its row and its `.sia/delta.md` section are marked `added`.
  - A 404 from `recrawl_app` (no finished crawl of the scope) means: `crawl_app` as in step 4. A 409 means: wait
    on its `crawlId`. The 3-crawl limit and the waiting rules are the same.
- **After each crawl ends:** `get_inventory_diff(projectId, environmentId, identityId)`. Write its summary, `added`,
  `removed`, `changed`, `notComparedScreens` and `affectedChecks` to `.sia/delta.md` (format in
  `references/coverage-report.md`). An empty diff ("Nothing changed") means that role needs no new work.
- **Phase 1b:** a model agent runs only for an app with changes. Its brief gets the app's Delta lines from
  `.sia/delta.md`. It updates the app's existing `.sia/system-model-<app>.md`: added screens and elements get new
  ids, and changed elements keep their id with the change noted. Removed elements are marked `removed in <crawlId>`
  and are never deleted from the model.
- **Phase 2:** plan rows only for `added` elements whose coverage is `untested`, and for `changed` elements (a
  rename or a new risk class needs its check reviewed). Every other row keeps its Coverage.
- **Phase 3:** the checkpoint also lists `affectedChecks` as "review: may fail or be stale", with `removed` or
  `changed` for each. **Never delete or rewrite a check because its element was removed:** the user decides.
  Screens in `notComparedScreens` (a PARTIAL crawl) are listed as not compared.
- **Phases 4–7:** build and run only the delta packages. Then `get_ui_coverage` for every re-crawled role, as usual.

**Phase 1a: crawl.** The orchestrator crawls before any model agent starts. Write each result to `.sia/crawls.md`
(format in `references/coverage-report.md`); the orchestrator reads that file and `get_crawl` summaries only.
1. **No crawler.** `crawl_app` not in your tool list (an older server): start no crawl; every brief gets
   `Inventory: not available (older server)`. The first `crawl_app` answering "not enabled": stop crawling; every
   app without a finished crawl gets `Inventory: not enabled on the server`. A `crawl_app` answering "off for this
   app" affects that app only: it gets `Inventory: off for this app` (someone with `plugin:manage` can turn it on in the
   app's Settings → MCP & plugin) and the other apps are still crawled. These apps are modelled by exploration
   as before, get one row in `.sia/crawls.md` with that status, and the pipeline goes on.
2. **Production.** Read each app's environment with `get_environment`. For one with `isProduction: true`, ask the
   user once whether the safe crawler may run there (the only question before the checkpoint). "No": that app gets
   `Inventory: not allowed`.
2b. **Earlier crawls (#177).** When `list_crawls` is in your tool list, read it once per app and role before
   starting (`list_crawls(projectId, environmentId, identityId, limit: 1)`). If the latest crawl has a non-empty
   `allowPosts`, the user approved those read-only POSTs earlier: write `previous allowPosts: <n> endpoints` in that
   row's Note, with the list itself. Phase 3 asks whether to restore them.
   Never pass them yourself before the user answers.
3. **Roles to crawl.** One crawl per identity of the app's project (`list_identities`), each a role. An app with no
   identity gets one signed-out crawl (no `identityId`); an app with identities gets no signed-out crawl (its public
   pages come from the code). This replaces sia-system-model's "signed out first" in this pipeline. So the gap stays
   visible, such an app gets a row `signed out · not crawled (public pages from code)` in `.sia/crawls.md`, and the
   final message lists it with the other not-crawled rows.
4. **Start** each with `crawl_app(projectId, environmentId, identityId, mode: 'safe', allowPosts: [])`. Pass both
   every time: the server keeps `allowPosts` from the project's previous crawl when it is left out, so an empty list
   is what makes this crawl open no POST endpoint. Hold **at most 3 crawls queued or running**; start the next as
   one ends.
   - A `restore allowPosts: <list>` Note on that row of `.sia/crawls.md` (the user said yes at an earlier
     checkpoint): pass that list instead of `[]`, in a full run, in delta mode and in its 404 fallback alike. Keep
     the Note on the rewritten row until a crawl has used it; then replace it with `allowPosts restored: <n> endpoints`.
   - 409 "already queued or running for this scope": wait on the `crawlId` it returns (it counts toward the 3);
     start no second one; Note `existing crawl (<mode from get_crawl>)`. A `write` one is still used for the
     inventory (this run started no write); its Note reads `existing crawl (write), not started by this run` and
     shows on the checkpoint.
   - 429: wait the `Retry-After` time and try again; never mark the role blocked for this.
   - Any other refusal: that app and role is `blocked: crawl failed: <error>`.
5. **Wait.** Poll `get_crawl(crawlId)` (about every 30 seconds) until `COMPLETED`, `PARTIAL`, `FAILED` or
   `CANCELLED`.
   - `COMPLETED` or `PARTIAL`: usable. Record screens and elements; for `PARTIAL` its stop reason goes in Note. A
     `hint` (screens that load data by POST) goes in Note and becomes a question at the checkpoint; never add
     `allowPosts`.
   - `FAILED` or `CANCELLED`: that app and role is `blocked: crawl failed: <stop reason or first error>`. Keep going.
     A failure to sign in means the identity itself is broken: say so in the checkpoint's Note ("fix this login in
     the web app"); that role's checks would fail the same way.
   - Still `QUEUED` or `RUNNING` 30 minutes after you started it (or began waiting on it after a 409):
     `blocked: crawl failed: timed out (<status>)` for this run; that
     app's model agent may start without it. There is no tool to cancel a crawl, so it **still counts toward the 3**:
     keep polling it with the others and start a new crawl only when one really ends. If it ends later, its row
     keeps the blocked Note for this run, gets its final status and counts, and `finished later` is added to the Note
     (the next run uses it).

**Phase 1b: model.** Start an app's model agent as soon as all of that app's crawls have ended (a timed-out crawl
counts as ended here); later apps' crawls
keep going meanwhile (crawls take no recording slot). Give one sub-agent per app the brief in
`references/model-agent-brief.md`, with its app's Inventory lines from `.sia/crawls.md`. Hold at most 3
running; start the next as one returns. On a 429 "Too many active recording sessions", an agent waits the
`Retry-After` time and tries again. Each writes only `.sia/system-model-<app>.md`, with every id prefixed by the app
slug, and returns one line (path + counts). Its `INV` gives, per crawled role, `<modelled>/<inventory screens>`;
each pair must be equal: if not, run the brief again once, then list the missing screens as `[UNVERIFIED]` gaps.
Copy each role's modelled number into `.sia/crawls.md`. A row of `.sia/crawls.md` that is blocked, not allowed,
not available, not enabled or off for this app counts as not crawled from here on: no `get_ui_coverage`, `EL-` rows or health pass for
it, and the final message lists it as "not crawled: <reason>".

Then the product pass (the orchestrator, or one sub-agent) merges them into
`.sia/system-model.md`:
- if `.sia/system-model.md` already exists, match each element to one already there and keep its id and
  Coverage; add only new elements, never renumber;
- add the `HOF-` hand-offs and the `DATA-` test-data plan (every row starts with May write `no`);
- the merged check plan, with its Coverage cells, lives in `.sia/system-model.md`. From here on that file is the
  one source for rows and Coverage.

**Phase 1c: screen states (ShipItAnyway #115).** Only when `set_screen_state` is in your tool list and the app was
crawled. The model agents write SIA nothing, so the orchestrator does this:
1. For each row of an app's `## Screen states` table, `set_screen_state(projectId, screen, name, kind, modelStateId,
   url, marker, stubs, dataNeeded)` (no `setupTestId` yet: no `DATA-` account is cleared before the checkpoint).
2. For every crawled role of the app, `crawl_app(projectId, environmentId, identityId, stateId, mode: 'safe',
   allowPosts: [])` for each state that can be reached (a `url` or `stubs`), with the phase 1a rules for the 3-crawl
   limit, 409, 429 and waiting. A state with neither stays `missing` and is not crawled.
3. `list_screen_states` per crawled app and role; record its `summary` in that role's Note in `.sia/crawls.md` (`states: 6: 2 crawled, 4 missing`). Its
   state-only elements and `missing` states feed phase 2 (sia-system-model's two screen-state plan rows).

**Phase 2.** Apply the derivation table of sia-system-model to every element: no judgement calls, so nothing is
missed. That includes its positive and negative rule: check that every `CAP-`, form, `RULE-`, `ST-` transition and
`HOF-` has a positive row and a negative row (or a negative with `n/a: <why>`) before the checkpoint.

**Element rows:** for every app and login that was crawled, call `get_ui_coverage(projectId, environmentId,
identityId)` and add one row per `untested` element, mechanically: id = its `planRow` (`EL-…`), Element = screen +
name + `revealLabel`, Kind `positive`, the check touches it with its `selector`. Fold an `EL-` row into the check of an
existing row on the same screen when one already reaches it; never drop one. A row needs no check only through
`set_element_exclusion(elementId, reason)` with a reason a reviewer can judge (decorative, external link out of
scope, logout); its Coverage is then `excluded: <reason>`.

**Checklist rows:** for the same inventory, apply `sia-system-model/references/element-checklist.md`: every element
gets its type's cases as `ELM-` rows (planned or `n/a: <why>`), boundaries and formats as data cases, and its `EL-` row
folds into its positive `ELM-` row. A plan missing a checklist row is not ready for the checkpoint. Package the rows
per screen.

Then split into work packages:
- one app area (a group of screens a role works in) or one hand-off group, at most about 8 checks;
- flows go into packages of their own, after the packages of the apps they touch;
- checks that write data are packaged **assuming their `DATA-` account will be cleared**, in packages of their own
  per account, so the checkpoint answer can drop them cleanly.

**Phase 3.** Write `.sia/plan.md` (format in `references/coverage-report.md`) and show it. It holds the counts,
Conflicts and Req-only items, the `DATA-` table, suites and schedule, the work packages, and an alert channel
(optional). Ask in one message for: approval, which `DATA-` accounts may write, how each Conflict is to be
read, each crawl `hint` from `.sia/crawls.md` (whether those endpoints may be added as read-only `allowPosts` for a
later crawl; the answer goes in the final message's follow-ups), each `previous allowPosts` Note (whether to restore
them; like a `hint`, a "yes" is used on the next run, never by a crawl after the checkpoint: write
`restore allowPosts: <list>` in that row's Note of `.sia/crawls.md` and list it in the final message's follow-ups.
The next run passes that list as `allowPosts` for that role, and its diff is handled as a delta), and the alert channel **type (slack or telegram) and a name only**. Never ask for the webhook URL or bot
token in chat. Record the answers in `.sia/plan.md` and `.sia/system-model.md`, then:
- packages for accounts not cleared are dropped; their rows get Coverage `blocked: needs a writable test account`;
- packages whose environment lacks `allowDataChanges: true` (or has `isProduction: true`) are dropped even when
  cleared; their rows get Coverage `blocked: needs a write-enabled environment (ask a project admin)`;
- Conflict rows → expected result as the user decided; Req-only rows → built, expected to fail. Rows expected
  to fail are built with `create_test(..., preflight: 'advise')`, so the draft is saved even though a step does
  not resolve.

After this, do not ask again. A missing credential: mark the rows that need it `blocked: missing <VAR>`, keep
going, and name the variable in the final message. The user sets its value in the SIA web app (or in a private
secret prompt, if the host offers one); the value never passes through chat and the agent never receives it.
