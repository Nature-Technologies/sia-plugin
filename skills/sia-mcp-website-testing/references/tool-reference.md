# ShipItAnyway MCP tool reference

Tool names below are bare; your harness may prefix them (`mcp__shipitanyway__…`,
`mcp__plugin_sia_shipitanyway__…`). The server is the source of truth: if a parameter here disagrees with
the tool's schema, trust the schema.

## Discovery

| Tool | Parameters | Returns |
|---|---|---|
| `list_projects` | – | projects you can access, with their `description` and `apiSettings` (the app's API test defaults: `baseUrl`, `timeoutMs`, `followRedirects`, `headers`; `null` when none) |
| `list_environments` | `projectId` | environments with variable **keys** (values never returned), plus `allowDataChanges`, `dataChangeOrigins`, `isProduction`, and for API tests `protected` (write requests need a person's confirmation), `allowPrivateNetwork` and `allowSelfSignedTls` (all read-only; missing reads `false`) |
| `get_environment` | `environmentId, projectId?` | one environment, keys only, with the same three fields. `projectId` is needed to read a product environment shared with that project. `allowDataChanges: true` means a project admin allowed writes there (on `dataChangeOrigins` only); only a project admin can change it, in the web app, never through MCP |
| `list_tests` | `projectId?` | `{id, name, url, mode, engine, goal, description, missingText}` per check; `engine` is `BROWSER`, `API` (an API test: see sia-mcp-api-testing) or `UI` (a UI test: see "UI tests and layout rules"); `mode` is AUTOMATED, MANUAL or HYBRID; `missingText` counts the empty goal/description/step text |
| `find_missing_text` | `projectId` or `productId` (exactly one) | Read-only. Per scope: the app/product (description) and every check/flow that lacks a goal, description or step title/description, with 0-based step indices. Run it when you start work; see `describe-existing.md` |
| `get_test` | `testId` | full check: goal, mode, steps (with indices and people fields), identity, retries, quarantine, data cases (secrets masked), and `leftData`: `{ runId, at, resources: [{ resource, creates }] }` when the check's latest run that wrote data created items it did not delete, else `null` (always `null` while the server's health-checks flag is off). A draft with `leftData` is not promoted |
| `list_suites` | `projectId` | suites with their check ids |
| `list_identities` | `projectId` | saved logins (session state never returned) |

## Recording (one live browser session per MCP connection)

The step-recording tools (`navigate`, `click`, `type`, `select`, `upload`, `assert`, `wait`, `switch_to_new_tab`,
`switch_to_tab`, `close_tab`, `save_value`, and `switch_session` in a flow) also take `title`
(**required**, plain words: "Click Sign in") and `description` (write one). A call without a title is refused.
`start_recording`, `observe`, `finish_recording`, `validate_test` and `save_test` take no step title.

| Tool | Parameters | Notes |
|---|---|---|
| `start_recording` | `projectId, url, environmentId?, device?, viewport?` | Starts a browser; `environmentId` resolves `{{VAR}}` in typed values; `viewport` (preset name or custom size) records at that screen size instead of the device's |
| `observe` | – | Accessibility snapshot + screenshot of the current page; records nothing |
| `navigate` | `url` | Records a `goto` |
| `click` | `selector` | |
| `type` | `selector, value` | Records `fill`; `value` may be `{{VAR}}` |
| `select` | `selector, value` | Records `selectOption` |
| `upload` | `selector, path \| fileIds, via?` | Exactly one of `path` and `fileIds`. Puts the files on the page and records the step: see "Upload steps" below |
| `assert` | `kind, selector?, expected?, attribute?, not?, exact?, nth?, timeout?` | kinds: visible, hidden, text, value, url, title, checked, count, attribute, enabled |
| `wait` | `for=selector\|url, selector?, url?, exact?, timeout?` | Records `waitForSelector` / `waitForURL` |
| `finish_recording` | – | Stops the browser, returns the recorded steps |
| `validate_test` | – | Replays the finished recording; reports bad selectors. Call after `finish_recording`, before `save_test` |
| `switch_to_new_tab` | `urlMatch?, timeout?` | Makes the oldest tab not yet switched to (optionally matching the `urlMatch` regex) the active page. A popup opened by a click or key press within about 500 ms is followed automatically (the result says `auto-recorded: switchToNewTab`) |
| `switch_to_tab` | `index` | 0-based tab, in the order tabs opened (`observe` shows "tab N of M"). Use after a page closed its own tab |
| `close_tab` | – | Closes the active tab and returns to the previous one |
| `save_value` | `name, source=text\|value\|attribute\|url, selector?, attribute?, frame?, timeout?` | Reads text, an input value, an attribute or the URL into `{{name}}` for later steps. The value is treated as a secret and never returned. `selector` is not used with `url`; `attribute` only with `attribute`. `RUN_ID` and `RESUME_URL` are reserved names |
| `save_test` | `name, goal, description, environmentId?, device?` (recording) or `projectId, url, steps, name, goal, description, environmentId?` (from steps) | Finishes an active recording automatically and creates the check. With `steps` it creates the check from them instead (an API test: every step a request step, `url` its base URL such as `{{API_BASE_URL}}`), saved as is: not quarantined, no `[DRAFT] ` prefix, no run. `goal` (what it proves) and `description` (what it does) are required. The result lists `warnings` for steps without a title or description |

Every recording action returns the new page view: read it before the next action.

**`recordingId`.** `start_recording` and `start_flow_recording` results include a line `recordingId: <id>`. Every
recording-scoped tool (`observe`, `navigate`, `click`, `type`, `select`, `upload`, `assert`, `wait`,
`finish_recording`, `save_value`, `switch_to_new_tab`, `switch_to_tab`, `close_tab`, `switch_session`,
`validate_test`, `save_test`, `save_flow`) takes an optional `recordingId`. Without it: one open recording is used;
several give "Several recordings are open; pass recordingId"; an unknown id gives "No open recording with id <id>".
`start_recording` and `start_flow_recording` also take an optional `parallel: true`, which keeps other open
recordings running. Without it, a new start stops any recording not started with `parallel: true`.
The backend allows 5 recording sessions at once across all users; on 429 "Too many active recording sessions" wait
`Retry-After` and retry.

**`expectedResult`.** The recording tools accept `expectedResult` (max 2000 characters) next to `title` and
`description`. Save warnings and `find_missing_text` flag "Step N (index N-1) has no expected result" for steps
whose action is any `assert*`, `waitForURL`, `waitForSelector` or `manual`.

## Upload steps

Files belong to the check or flow that sends them (plus older "app files", which any check of the app may use).

- **In a recording**, `upload` takes `path` (one file, uploaded first) or `fileIds` (up to 20). `fileIds` reach only
  the files this recording already uploaded and the app files, never a saved check's own files. `via` is `input`,
  `chooser` (click the target, answer the file chooser) or `drop` (drag and drop, at most 10 MB in total per step);
  omit it to decide from the target (a file input takes the files, anything else is clicked).
- **`path` is read on the MCP server's disk**, and only inside the `uploads` folder of the MCP server package
  (`mcp-server/uploads`; `/app/mcp-server/uploads` in Docker). Relative paths resolve against it. Over HTTP that is not
  your machine: the user copies or mounts the file there, or attaches it in the web app.
- A file uploaded with `path` is held by the recording until `save_test` or `save_flow` claims it. Unsaved, it is
  deleted after 24 hours. If the backend restarts, `upload` answers `Recording not found`: start the recording again.
  If the step fails after the upload, the error gives the `fileIds` to retry with.
- **Recorded steps saved by another tool** (`create_test`, `update_test`, `create_flow`, `update_flow`): pass that
  `recordingId`, so the save keeps the files.
- **A saved check or flow**: `upload_api_file(projectId, testId, path)`, then `update_test` / `update_flow` with a step
  `{action: 'upload', selector, files: [fileId], options: {uploadVia?}}`. For a flow, `testId` is the flow's id and
  `projectId` the app of the nearest `switchSession` before the step.
- A step may be saved with no files (the UI recorder and import leave it so), but its run fails until files are
  attached.
- **One file per data case**: save the step with `value: "{{UPLOAD_FILE}}"` (any variable name) and no `files`; a
  step that has `files` ignores `value`. The run puts the variable's value (data case or environment) in first, then
  looks that file id up as it does an id in `files`. One variable holds one id: use `files` for several files.
  `upload` in a recording cannot write this step: add it with `create_test` or `update_test`.
  Save does not check the ids in data cases, so a wrong one fails at the upload step. A file id in a data case counts
  as a use of the file (it is kept from deletion and expiry); an id kept only in an environment variable does not.

## Editing checks

| Tool | Parameters | Notes |
|---|---|---|
| `create_test` | `projectId, name, goal, description, url, steps[], environmentId, identityId?, device?, extraViewports?, retryCount?, preflight?, engine?, screenSizes?, layoutOverrides?` | Needs `checks:edit`. Each step needs a `title`; `environmentId` is required; `retryCount` 0-3. Runs a selector preflight (`POST /tests/validate`) **signed out and without environment values**. `preflight`: `block` (default) or `advise`. The effective mode is `advise` when `preflight: 'advise'` is passed, when `identityId` is set, or when the url or a step's selector / value / expected uses `{{VAR}}` (the signed-out preflight cannot judge those pages), or when every step is `manual` (the preflight cannot check them); otherwise `block`. If the preflight itself errors, `advise` mode saves anyway with `preflight: {error}`, and `block` mode saves nothing and says to pass `preflight: 'advise'`. In `block` mode any `not_found`, `ambiguous` or `action_failed` (or a report without results) returns `{saved: false, preflight, preflightMode, next}` and saves nothing (skipped steps do not block). In `advise` mode the draft is always saved and the report is returned for reading. Pass `preflight: 'advise'` for a check expected to fail (Req-only, known bug). On save it creates `[DRAFT] <name>`, quarantines it, triggers one run (an all-manual check is saved quarantined with no run: `runId: null`, `manual: true`; a person runs it in the web app and it is promoted after that, never deleted for lacking automated runs; a run refusal is not a failed fix round), and returns `{saved: true, testId, name, quarantined: true, runId \| null, manual?, runError?, preflight, preflightMode, next, warnings?}`. If quarantining fails it deletes the draft and returns `{saved: false, quarantineError, deleted, testId (only when not deleted), preflight, preflightMode, next}`; no run starts. If `deleted` is false, `delete_test` that `testId` before retrying. Every result carries `preflightMode` (`block` \| `advise`). The preflight is a selector check only (it skips waits, URL / title / hidden asserts, and steps after an unresolved `{{VAR}}` or a session switch): the runs are the real proof. Promote with `update_test` (see "Build from steps" in the skill). **`extraViewports`** (up to 9 extra screen sizes): the preflight runs at the base and each extra and block mode names the failing screen size; when several runs start the result also carries `runIds` (base first). **UI test** (`engine: 'UI'`, or any `screen` step): see "UI tests and layout rules" below; it skips the preflight (`preflight: null, preflightMode: 'skipped'`) and is otherwise saved and run the same way |
| `update_test` | `testId, ops?, changeNote?, goal?, description?, name?, url?, environmentId?, identityId?, device?, extraViewports?, retryCount?, retryBackoffMs?, quarantined?, allowPreempt?, screenSizes?, layoutOverrides?` | `ops` (every `index` is 0-based, as in `get_test`; warnings say "Step N (index N-1)"): `insert{index,step}`, `replace{index,step}` (both need a step `title`), `describe{index, title?, description?, expectedResult?, overwrite?}` (text only; refuses non-empty text without `overwrite: true`), `delete{index}`, `move{from,to}`, applied in order. `changeNote` is the version's note (e.g. "Added titles and descriptions"). The result carries `warnings` for steps still lacking text, and for an empty goal or description. `identityId`/`environmentId`/`goal`/`description` `null` clears (never clear text you did not write). `retryCount` 0–3. `mode` is accepted and ignored: the type follows the steps (`manual-and-hybrid.md`). `allowPreempt` (default `true`) lets a run pause between steps so a person can use the browser node for a manual session; resume restores cookies, storage and the URL but not unsaved page state. Set `false` for checks with fragile page state. Flows are never paused. **`extraViewports`**: up to 9 extra screen sizes (preset name or custom `{name,width,height,isMobile?,hasTouch?,deviceScaleFactor?}`), each different from the base device and from each other; each adds one run per data case; max 100 runs per check per trigger; `null` clears. **UI test**: `ops` take `screen` steps; `screenSizes` and `layoutOverrides` as for `create_test`. A change that checks less (a new mask, ignore area or component, a screen or screen size removed, looser overrides) is not saved: it returns `{applied: false, proposal, loosenings, message, next}` and waits for a person |
| `delete_test` | `testId` | |
| `set_test_data_case` | `testId, name, variables?, deleteKeys?, secretKeys?, enabled?` | Creates or updates a data case; secret keys are encrypted and never returned |
| `delete_test_data_case` | `testId, name` | |
| `accept_healed_selector` | `runId, stepIndex` | Writes a selector the run healed back into the check (see the debugging skill) |

## API tests

See **sia-mcp-api-testing** for the workflow and the request step fields.

| Tool | Parameters | Notes |
|---|---|---|
| `send_api_request` | `projectId, step, environmentId?, baseUrl?, variables?, testId?, dataCaseName?` | Needs `checks:edit`. Sends one request step now (nothing is saved) and returns the masked request, the response, each assertion's result and the extracted values. Pass the `variables` a send returned to the next one; secret extracts come back sealed (valid 30 minutes). 30 sends a minute. A write on a `protected` environment is refused (409). To send a stored file, pass the `testId` that owns it |
| `upload_api_file` | `projectId, testId, path` | Needs `checks:read` and `checks:edit` (it polls `get_api_file`). `testId` is a saved check, flow or API test: the file belongs to it and only it can send the file. `path` must be inside the `uploads` folder of the MCP server package, on the MCP server's disk (see "Upload steps"). Streams the file into the file store (hashed first, sent in parts) and waits until it is `ready`: returns `{fileId, size, sha256, status}`. Use the `fileId` in an upload step's `files`, or as a `file` body or a multipart file part in that API test |
| `list_api_files` | `projectId, testId?` | Needs `checks:read`. With `testId`: that test's files plus the app's older shared files; without: every file in the app. Each: id, filename, size, status, sha256, expiry, `usedBy` count, `testId` (null for an older shared file) |
| `get_api_file` | `projectId, fileId` | Needs `checks:read`. One file with `usedBy`: the tests that reference it |
| `delete_api_file` | `projectId, fileId` | Needs `checks:edit`. Refused (409) while a test uses the file |
| `import_api_tests` | `projectId, source=openapi\|postman\|curl\|sia, text, groupBy?, schemas?, create?` | Needs `checks:edit`. `create: false` previews the drafts (`notes`, `issues`); otherwise creates every draft without issues, at most 20 per call, and returns `created` and `notCreated`. `groupBy` and `schemas` are OpenAPI only |
| `get_run_exchanges` | `runId, attempt?` | Needs `runs:read`. Every request and response of an API run attempt (latest by default), masked, with timings and each request's `title` and `expectedResult`. After retention: `{expired: true, message}` |
| `update_app` | `projectId, description?, overwrite?, apiSettings?` | Needs `project:manage` (not in the plugin preset). `apiSettings` replaces the app's API test defaults whole; `null` clears |

## Identities (saved logins)

| Tool | Parameters | Notes |
|---|---|---|
| `create_identity` | `projectId, name, loginTestId, loginDataCaseName?, ttlMinutes?, probeUrl?, probeSelector?` | `probeUrl` and `probeSelector` are set together or not at all |
| `update_identity` | `identityId` + any of the above | |
| `invalidate_identity` | `identityId, environmentId?` | Forces a fresh login next run; also clears a recent failed-login marker |

## Crawling (safe crawler: maps every element, changes no data unless write mode is allowed)

| Tool | Parameters | Notes |
|---|---|---|
| `crawl_app` | `projectId, environmentId?, identityId?, startUrl?, mode?, limits?, include?, exclude?, origins?, allowPosts?, denyClicks?, stateId?` | `checks:edit`. Starts a server-side crawl as one login (none = signed out); returns `{ crawlId, status }`. `mode: 'safe'` (default): every write is blocked. `mode: 'write'`: only with an `environmentId` whose `allowDataChanges` is true and a start URL on its `dataChangeOrigins` (otherwise refused); never on an `isProduction` environment; writes really reach those origins (recorded as sent), other sites stay blocked, delete-like buttons are never clicked and delete-like requests stay blocked. Ask the user before every write crawl. Takes minutes: poll `get_crawl`. One active crawl per app and scope (a second answers 409 with the running `crawlId`). `allowPosts`: named read-only endpoints only, with the user's OK. Settings are kept for the next crawl. `stateId` (#115) crawls one screen in one state from `list_screen_states`: it starts at the state's URL (no `startUrl`), applies its stubs, checks its marker (else `FAILED state_not_reached`), and tags what it finds with the state; a state with a setup check needs a write-enabled environment. "Not enabled" (server) or "off for this app" → use `observe`; for the app case, tell the user someone with `plugin:manage` can turn it on in the app's Settings → MCP & plugin |
| `get_crawl` | `crawlId` | `checks:read`. Status, counts, stop reason, first 20 errors, screens (degraded ones list the POSTs they needed), resources (`resource`, `creates`, `updates`, `deletes`, `hasDelete`), `hint` when a screen is degraded. Never the element list |
| `recrawl_app` | `projectId, environmentId?, identityId?, allowPosts?` | `checks:edit`. #117: crawls one scope (environment + login) again with the same start page and settings as its last crawl, including the read-only POSTs allowed then (`allowPosts` replaces them, only with the user's OK). Always a safe crawl, even after a write crawl. 404 = never crawled (use `crawl_app`); 409 = a crawl is running (its `crawlId`: wait for it). Poll `get_crawl`, then `get_inventory_diff` |
| `get_inventory_diff` | `projectId, environmentId?, identityId?, fromCrawlId?, toCrawlId?` | `checks:read`. #117: what changed between two crawls of one scope (default: the latest against the one before). `summary` ("+6 elements, −2, ~1 changed, 3 checks affected"); `added` with each element's coverage (untested first); `removed` (archived, never deleted); `changed` with `fields` (`name` for a rename, `risk`, `selector`, `states`, `traits`); `notComparedScreens` (screens a PARTIAL crawl did not finish); `affectedChecks` (checks that touch a removed or changed element: review them, never delete them because of this). Lists capped at 200 with `totals`. Counters and dates in names are never changes |
| `list_crawls` | `projectId, environmentId?, identityId?, limit?` | `checks:read`. #117: the latest full crawls of one scope, newest first: status, counts, `createdVia` (web, mcp, api, schedule) and the `allowPosts` each one used. Read it before crawling again to see which read-only POSTs the user approved earlier (#177) |
| `list_ui_elements` | `projectId, environmentId?, identityId?, screen?, kind?, risk?, q?, includeGone?, stateId?, cursor?, limit?` | `checks:read`. Compact rows: `fingerprint, screen, kind, role, name, risk, revealLabel, selector`, plus `blocked` requests for writes, `traits` (what a field accepts: `inputType`, `required`, `readonly`, `minLength`/`maxLength`, `min`/`max`/`step`, `pattern`, `accept`, `multiple`, `options`; where it sits: `inDialog`, `inTable`, `sortable`, `inForm`, `newTab`, `pagination`, `navigatesTo`; absent for elements crawled before #112) and `states` (the screen states it was seen in, #115); `stateId` lists one state's elements. Pages with `nextCursor`. Pass the same `environmentId`/`identityId` as the crawl: each pair is its own inventory |
| `get_ui_coverage` | `projectId, environmentId?, identityId?, screen?, stateId?, untestedLimit?` | `checks:read`. Element coverage for one crawled login: `summary`, `totals`, one line per screen (`/orders 38/42 tested (2 excluded, 2 untested)`), `untested` rows (`elementId, planRow EL-…, screen, kind, name, risk, revealLabel, selector`, `pending` drafts / known-bug checks that touch it but do not count yet), and `done` (true only at 0 untested). `stateId` (#115) counts only that state's elements. Counts what the latest passing run of each check actually touched. "Not enabled" → the crawler is off |
| `generate_health_checks` | `projectId, environmentId?, identityId?, checkExternalLinks?, includeDataCycles?` | `checks:edit`. Needs health checks and the crawler on for the server (Admin settings → MCP & plugin) and for the app (app Settings → MCP & plugin), and a crawl (`crawl_app`) of the same login. One generated check per screen that clicks every element in safe mode (writes blocked) and flags crashes, console errors, 5xx, error or blank pages, dead buttons and broken links. They live in a suite `Health checks · <env> · <role>` and are regenerated after each crawl. Read-only: to change one, regenerate it. `includeDataCycles` also drafts quarantined create→verify→delete checks (`dataCycles`); a resource with no delete is refused, a draft whose resource is gone is `retired`; they run only on a write-enabled environment |
| `get_health` | `projectId, environmentId?, identityId?` | `checks:read`. One line per screen from its latest health run, every finding (`element, revealLabel, reasons, details, runId, stepIndex, bug {title, body}`), `healthChecked` (elements reached), and `dataLeftInApp`: checks whose latest run created data it never deleted (the whole app, every login) |
| `set_health_ignore` | `projectId, match?, applies?, note?, ruleId?, remove?` | `checks:edit`. Ignores known noise in health checks: `match` is plain text (case-insensitive) or `/regex/`, `applies` `console` \| `request` \| `any`. `remove: true` with `ruleId` deletes a rule. Never ignore a real error of the app |
| `list_screen_states` | `projectId, environmentId?, identityId?` | `checks:read`. #115 screen × state grid for one login: `summary`, one line per state (`/orders/:id · Paid (ENT-order:Paid): covered, 2/2 tested, 1 state-only; expected absent: Cancel order (in Pending)`), `states` (`stateId, status covered/crawled/crawling/missing, tested/total, stateOnly`), `missing` rows with `needs` and `reason` (never skipped silently), and `done` (every state covered). Expected-absent controls are present in another state of the screen and are never counted as missing coverage |
| `set_screen_state` | `projectId, screen, name, kind?, modelStateId?, url?, marker?, stubs?, setupTestId?, dataNeeded?, stateId?, remove?` | `checks:edit`. Adds or updates one state of a screen (by route pattern and name, case-insensitive). `modelStateId` is the model entity and its state, e.g. `ENT-order:Paid`. Reach it by `url` (a record or filter URL), `stubs` for empty, error and loading, and a `marker` (`{ text }` or `{ selector }`) the page must show. Each stub is `{ url, method?, respond }`: `url` a full-URL glob (`{{BASE_URL}}/api/orders*`), `method` `GET` (default) or `HEAD` (any other method is refused with 400), `respond` `{ status, body?, contentType? }`, `'abort'` (network error) or `'hang'` (never answers: loading); at most 10. `setupTestId` runs that check first, only on an environment with `allowDataChanges: true` and with the user's OK. A full `url` must open `screen` (400 otherwise). `remove: true` deletes it, by `stateId` (then `screen` and `name` may be left out) or by `screen` + `name` (a full URL or a concrete path finds its route pattern); `stateId` is used only with `remove`. A delete while its crawl runs answers `{ error, crawlId }` |
| `set_element_exclusion` | `elementId, reason?, remove?` | `checks:edit`. Marks an element as needing no check, with a reason (≥ 3 characters, e.g. "decorative", "external link, out of scope"); it then counts as covered for every login. `remove: true` counts it again. Never exclude an element only because its check is hard to write |

## UI tests and layout rules

A UI test is a check with `engine: 'UI'`: `screen` steps plus setup steps that only reach a state (`goto click
fill press keyboardPress selectOption upload waitForSelector waitForURL`; at most 200 screens). A `screen` step is
`{action: 'screen', title, value?, screen?}`: `title` required, unique ignoring case, ≤ 80 characters; `value` a URL
or path (opened first; without it the screen is the page the setup steps left; blank is refused); `screen` holds
`component?` (selector), `fullPage?`, `masks?` (≤ 20 selectors), `ignoreAreas?` (≤ 20 rectangles, CSS px),
`freezeTime?`, `rules?` (rule text for this screen). `screenSizes`: `'APP'` (follow the app; default) or `'OWN'`
(the test's `extraViewports`). `layoutOverrides`: rule text for this test on top of the app's (≤ 64 KB; `null`
clears). Screens with `engine: 'BROWSER'`, assertions in a UI test, and `screenSizes` / `layoutOverrides` on a
non-UI test are refused. Flows refuse screen steps; the recording tools never record them.

| Tool | Parameters | Notes |
|---|---|---|
| `list_crawl_screens` | `projectId, environmentId?, identityId?` | `checks:read`. Screens a crawl found for one login (omit both ids for signed out): `screens[] {screen, title, sampleUrl, degraded, elements}` and ready-made `steps[] {action: 'screen', title, value}` to pass to `create_test` (`engine: 'UI'`) or insert with `update_test`. Pick the key screens |
| `get_layout_rules` | `projectId` | `checks:read`. `{version, source, note, createdAt, createdByEmail, createdVia, builtins[], builtinsOn, limits, pendingProposals}`. `builtins` lists the 14 built-in checks (id, plain name, fail/warn, where they apply, settings). Pass `version` as `baseVersion` to `set_layout_rules` |
| `test_layout_rules` | `projectId, testId, source, sizes?, environmentId?, recording?, recordingId?, waitSeconds?` | `checks:read` + `runs:trigger`. Tries draft rules on a UI test's screens (with its own overrides on top) without saving anything: no run, no pictures, no alerts. `sizes`: names of the test's screen sizes (default all). `recording: true` checks the open recording's page now, at its own size (no `sizes` / `environmentId`). `waitSeconds` 0–300, default 120. Returns `{status, previewId, summary, screens[] {screen, size, case?, problems[] {rule, line, severity, status, message, element}, info?, incomplete?, note?}, next}`; `status` DONE, ERROR (with what it found), CANCELLED, or QUEUED / RUNNING (poll `get_layout_preview`). `status` NEW would fail a run, KNOWN passes. A draft with mistakes: `{status: 'INVALID', errors: ['Line N, column M: …']}`. Too many tries (429), not a UI test, unknown size: `{status: 'REFUSED', error}` |
| `get_layout_preview` | `previewId` | `checks:read`. The same result for a preview still running. Previews expire after 24 h |
| `set_layout_rules` | `projectId, source, baseVersion, note?, recordCurrentAsKnown?` | `checks:read` + `layouts:edit`. The whole text replaces the current one (empty = built-ins only). Run `test_layout_rules` on the same text first. `baseVersion` is required: the `version` from `get_layout_rules` your text is based on. Returns `{applied: true, version}`; or `{applied: false, proposal, loosenings[] {kind, ruleRef, detail, where?}}` when the save checks less or uses `recordCurrentAsKnown` (nothing changed; a person accepts it in the app); or `{applied: false, errors: ['Line N, column M: …']}`; or `{applied: false, error}` when someone saved first (409: read again, redo, try, save). `note` ≤ 500 characters: say why |

## Running

| Tool | Parameters | Notes |
|---|---|---|
| `trigger_run` | `environmentId, testId \| suiteId, identityId?, viewport?, ci?{repo, sha, ref?, prNumber?, runUrl?}` | `viewport` (preset or custom) runs the check at only that size, one run per enabled data case, not saved, not with a suite; the answer lists `runIds`. `ci` links runs to a commit; suite runs post a GitHub status when the project has a token |
| `list_runs` | `projectId, viewport?, status?, trigger?, since?, testId?, layout?, limit?, cursor?` | status: PENDING, RUNNING, SUSPENDED, PASSED, FAILED, ERROR, CANCELLED; `trigger`: MANUAL, SCHEDULE, CI, MCP, IDENTITY, ASSIST or GITHUB (a run started by a GitHub webhook rule, ShipItAnyway #89); `viewport=<name>` or `Default` filters by screen size; `layout: 'problems'` keeps only UI test runs whose last attempt found new layout problems |
| `get_run` | `runId` | Full evidence; see the debugging skill. `viewport` is `{name,label,width,height,isMobile}`, or null for the base without a device. Also `executionMode` (AUTOMATED or MANUAL: run by the worker or by a person), `executedByEmail`, and `review` (`null` when not reviewed; `state` APPROVED, REJECTED or IN_PROGRESS, `verdict`, `note`, `stepVerdicts`, `reviewerEmail`, `decidedAt`). A review never changes the run status, and only a person writes one, in the web app. A run a GitHub webhook rule or the `/ci/runs` action started also has `ciContext` `{actor, event, workflow, branch, repoId}` (absent on other runs; a field can be null). A UI test run also has `layout` (`summary`, `ruleVersion`, `screens[]` with problems and picture); see the debugging skill |
| `get_run_batch` | `batchId` | A batch of runs (e.g. one per data case). UI test runs carry `layoutSummary` `{screens, problems, known, warnings, pictures {new, changed, same}, incomplete}`; read the problems with `get_run` |
| `cancel_run` | `runId` | Paused/queued: ends now. Running: stops before its next step (`requested`). Ends FAILED with `cancelledBy` |
| `resume_run` | `runId, signal?, data?` | Delivers a signal (or ends a durable wait now); `data` is ≤ 20 flat string keys |
| `get_resume_url` | `runId` | Reveals a live resume credential: only to hand to an external system |
| `list_manual_tasks` | `projectId?` | Manual steps that automated runs are paused at (title, inputs, deadline). Read-only: a person completes them in the web app |
| `get_manual_task` | `runId, stepIndex` | One paused manual step with the check's goal and steps. Read-only |

`trigger_run` is refused for a MANUAL check, and for a HYBRID check when the server's `MANUAL_STEPS_ENABLED` is
off or step 1 is manual; a person runs those in the web app.

## Products, apps and flows

`list_organizations`, `list_products`, `get_product`, `create_product`, `update_product`, `create_app`,
`update_app`, `list_product_environments`, `create_product_environment`, `list_product_identities`,
`create_product_identity`, `list_flows`, `get_flow`, `start_flow_recording`, `switch_session`, `save_flow`
(`name, goal, description`), `create_flow`, `update_flow`, `delete_flow`, `run_flow`, `trigger_product_run`:
parameters and rules in `flows-and-products.md`. `create_app`, `update_app`, `create_product` and `update_product`
need `project:manage` / `products:manage`, which the SIA plugin preset does not carry.

## Project setup

| Tool | Parameters | Notes |
|---|---|---|
| `create_environment` | `projectId, name, variables?` | |
| `set_environment_variables` | `environmentId, variables?, deleteKeys?` | Upsert; values write-only |
| `create_suite` | `projectId, name, testIds` | ≥ 1 check |
| `update_suite` | `suiteId, name?, testIds?` | `testIds` replaces the whole list |
| `delete_suite` | `suiteId` | Refused while a schedule runs it |
| `create_schedule` | `projectId, name, cron, suiteId \| testId, environmentId?, timezone?` | 5-field cron; IANA timezone, default UTC |
| `create_channel` | `projectId, name, type=slack\|telegram, config, onFailed?, onRecovered?, onPassed?` | `config` is write-only: slack `{webhookUrl}`, telegram `{botToken, chatId}` |
