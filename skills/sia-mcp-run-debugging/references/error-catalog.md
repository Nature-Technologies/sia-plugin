# Error catalog

Messages as they appear in `get_run` (`error` and `stepResults[].error`). `N` is the 1-based step number;
`stepResults[].index` and `update_test` indices are 0-based (`index = N - 1`).

## Selectors

| Message (pattern) | Cause | Fix |
|---|---|---|
| `<action> failed: selector not found for step N. Tried: <sel> => 0; …` | Nothing matched the selector, its rewrites or the healing candidates | Check the screenshot: wrong page, element not rendered yet, renamed, or hidden behind a modal. Add a wait, fix the name, or dismiss the modal first |
| `<action> failed: selector ambiguous for step N. "<sel>" matched K elements` | Names match as substrings, or the element repeats (rows, cards) | `exact: true` in the getBy options, scope with CSS `>>`, or `options.nth` |
| `<action> failed for step N. Unique selector found: <sel>. <reason>` | The element was found but the action failed | Read `<reason>`, below |
| `… Likely cause: The target is blocked by another element or overlay intercepting pointer events.` | Cookie banner, modal, toast or sticky header covers it | Close the overlay first, or wait for it to disappear (`waitForSelector` + `assertHidden`) |
| `… The target element is not visible.` | Collapsed menu, inactive tab, display:none | Open the menu/tab first |
| `… The target element is outside of the viewport.` | Off-screen in a scroll container | Target a visible ancestor first, or use a device with a larger viewport |
| `… The target element is disabled.` | Form not valid yet, request in flight | Fill required fields first; `assertEnabled` before clicking |
| `… The target element was detached before the action completed.` | Re-render (SPA) replaced the node | Wait for the page to settle (`waitForURL`, `waitForSelector`) before acting |
| `… The locator matched multiple elements in strict mode.` / `strict mode violation … resolved to 2 elements` | Assertion target not unique | `options.nth: 0` or a narrower selector |
| `<action> failed for step N. Match <n> of <sel>. …` | `nth` is out of range or that match is not actionable | Fewer matches than expected: check the screenshot, adjust `nth` |
| `Unsafe locator rejected: "…"` | Selector outside the allowed grammar (chained calls, JS) | Rewrite with a single `page.getBy…`/`page.locator` call |

## Screen sizes

| Symptom | Cause | Fix |
|---|---|---|
| Any message ending `(at <viewport label>)` | Failed at that screen size (`get_run` → `viewport`). Check whether the other sizes in the batch passed | If they did, usually a layout difference: hidden menu, hamburger, collapsed table. Record at that size (`start_recording viewport=…`). If the steps must differ there, move a preset size to its own check with that `device` (remove it from `extraViewports`); a custom size cannot be a `device`, so make the steps work there or use the nearest preset. Don't loosen the selector |
| `The target element is not visible.` at one size only | Control hidden or moved into a menu at that width | Open the menu first at that size |
| Trigger refused over 100 runs / suite skips a check with a reason | Base + extra sizes × data cases exceeds 100 per check | Drop sizes or data cases |

## Assertions and waits

| Message (pattern) | Cause | Fix |
|---|---|---|
| `expect(…).toBeVisible() … element(s) not found` / `Timeout … exceeded` | Not there within the timeout | Screenshot first. Then a longer `timeout`, a preceding wait, or a real site bug |
| `toHaveText` / `toHaveURL` / `toHaveTitle` with Expected vs Received | Value differs | Received shows reality: fix `expected`, or it's a site bug. URL/title/attribute are regex unless `exact: true` (escape `?`, `.`, `+`) |
| `Expected value is required` | Empty `expected` | Assert a real value |
| `Negate (not) is only valid on assertions.` | `not` on a non-assert step | Remove it |
| `Unresolved template variable in step N: …` | A `{{VAR}}` has no value in the environment or data case | `list_environments` keys; `set_environment_variables`; check spelling and case |
| `keyboardPress failed: key is required…` / `<action> failed: selector is required…` | Incomplete step | Add the missing field |

## Upload steps

`…` below is `Step N "title"`. A run that fails with one of those is not retried, except where noted.

| Message (pattern) | Cause | Fix |
|---|---|---|
| `…: no file attached.` | The step has no files (saved empty, recorded in the web UI, or imported) | `upload_api_file` for this check, then `update_test` the step's `files` |
| `…: a file it names no longer exists; attach a file again.` | Deleted file, another check's file, or a flow step whose app (nearest Switch) differs | Upload again for this check or flow and update `files` |
| `…: file "name" expired on YYYY-MM-DD; upload it again.` | Past the app's file retention | Upload again, update `files` |
| `…: file "name" is not ready (status).` | Still uploading or verifying, or failed | `get_api_file` until `ready`, or upload again |
| `…: the stored content of "name" is missing; upload it again.` | The object is gone from the store | Upload again |
| `…: reading file "name" from storage took too long.` | The store stalled (may be retried) | Retry; check the storage service |
| `…: drag and drop takes up to 10 MB in total; this step has N MB.` | Files too large for `drop` | `options.uploadVia` `input` or `chooser` |
| `…: this input takes one file; the step has N.` | The input or chooser is not `multiple` | One file per step |
| `…: clicking the target opened no file chooser within N s.` | Wrong target, or the page was not ready (may be retried) | Target the button or the file input; add a wait before |
| `API file not found or not accessible: <id>` (save or `upload`) | The id is unknown, another check's, or (in a recording) a saved check's own file | Use a file of this check; in a recording upload with `path` |
| `path must be a file inside <folder> (on the MCP server's disk): copy or mount the file there` | `path` is missing or outside the `uploads` folder | Ask the user to copy or mount it there, or to attach it in the web app |
| `Recording not found` (404) on `upload` | The backend restarted, or the recording ended | Start a new recording |

## Identities (saved logins)

| Message | Cause | Fix |
|---|---|---|
| `Identity "<name>" login failed (run <id>)` | The login check failed | `get_run(<id>)` and debug the login run itself; then `invalidate_identity` |
| `Probe selector not found for identity "<name>" after a fresh login (check probeSelector)` | Login worked but the probe selector/URL is wrong | Open `probeUrl` live, `observe`, fix with `update_identity`, then `invalidate_identity` |
| `Probe URL origin is not covered by identity "<name>" login state` | Probe on a different host than the login | Use a probe URL on the signed-in origin |
| `Probe URL for identity "<name>" is not allowed (http and https only)` | Bad scheme | Use http(s) |
| `Timed out waiting for identity "<name>" login` | Another run's login for the same identity took too long | Rerun; if repeated, debug the login check (slow site, rate limit) |
| `Identity "<name>" data case "<case>" is missing or disabled` | `loginDataCaseName` points nowhere | Fix the case name or enable it |
| `A login check cannot contain wait steps` / `cannot itself run as an identity` | Invalid identity setup | Keep login checks plain: no waits, no identity |

Signed-in pages that suddenly show the login form mid-run usually mean **a check logged out** while sharing the
identity (server-side logout revokes the session for everyone). Give the logout check its own login.

## Run-level states

| Symptom | Cause | Fix |
|---|---|---|
| `cancelledBy` set, status FAILED | Someone cancelled it | Not a check failure |
| `timedOut: true` | Run exceeded its time limit | Find the slow step via `durationMs`; split long flows |
| PASSED but `previousAttempts` non-empty | Passed on retry: flaky | Treat as a failure to investigate; see Flaky checks in SKILL.md |
| 429 in the trace on login | Login rate limit (10 / 5 min per IP; all runs share the worker IP) | Use identities; stagger schedules; rerun later |
| A step takes ~30 s then passes | Waiting on a default timeout somewhere (or a platform stall on older servers) | Trace: find the call that waited; compare with a lone rerun |
| `egress_blocked: the page tried to reach <host>, a private or metadata address` (run `trigger` GITHUB, preview URL) | A run against a GitHub pull request preview may only reach public hosts | Not a check failure: point the check at the preview's public URL, or ask an admin to allow the host in the environment's preview hosts |
| Run has `ciContext` and its GitHub check stays in progress or ends with the error "mapping_removed" | The repo mapping was deleted while the check was open | Not a check failure: an admin recreates the mapping in the app's Settings → Integrations; rerun from GitHub |

## API tests

| Message (pattern) | Cause | Fix |
|---|---|---|
| `{{X}} is not set.` | A request uses a variable that no environment, data case or earlier extract set | `list_environments` keys; set it, fix the spelling, or check the request that should extract it |
| `{{X}} was never set` (a cleanup request, skipped) | The request that extracts `X` never ran (an earlier failure) | Expected after an early failure; fix that failure first |
| `Login auth was removed from API tests; set this request's Auth to Bearer, Basic or API key.` | The test was saved with Login auth before it was removed | `update_test` `replace` the request with Bearer, Basic or API key auth (`sia-mcp-api-testing`, "Login token") |
| `… is not allowed: private, loopback, link-local and cloud metadata addresses are blocked.` | The host is private (localhost, 10.x, 192.168.x, a metadata address) | Use a public host, or a project admin turns on the environment's private-network switch (if the server allows it) |
| `Only http and https URLs can be requested.` | Another URL scheme | Fix the URL or the base URL |
| `<host> did not resolve to an address.` | DNS: wrong host or `{{API_BASE_URL}}` | Check the environment's base URL |
| `Request timed out after N ms.` | Slow API or a hung endpoint | A higher `timeoutMs` (capped by the server) only when the API is meant to be slow; otherwise an API or environment issue |
| `Too many redirects …` / `Redirect from https to http refused: …` | A redirect loop, or a downgrade | Fix the URL; set `followRedirects: false` and assert the redirect status instead |
| `The request body is larger than N bytes.` | The body exceeds the server limit | Send a smaller body |
| 409 `"<env>" is a protected environment and this test writes (…)` | A write request on a protected environment, over MCP or `trigger_run` | A person confirms the writes in the web app, or run on an environment that is not protected |
| `Re-approve writes on "<env>" for this schedule …` | A scheduled run of a write test at a version the schedule did not approve | A person re-approves the schedule in the web app |
| A self-signed certificate error | The API uses a self-signed certificate | A project admin turns on the environment's self-signed TLS switch |
| `get_run_exchanges` → `{expired: true}` | Bodies removed after retention | Use the assertion results in `get_run`; rerun for fresh evidence |
| `File is larger than N bytes.` (413) | An upload or content PUT is over the file size limit | Send a smaller file, or ask an admin to raise the limit |
| `Uploaded size N does not match the declared size M.` | The file changed while uploading, or the upload was cut | Upload it again; do not edit the file during the upload |
| `Checksum does not match: expected X, got Y.` | The stored content has another SHA-256 than the one declared | Upload it again; check the file did not change on disk |
| `File "name" is not ready (status).` | The request uses a file still uploading or verifying, or one that failed | Wait for `get_api_file` to show `ready`, or upload it again |
| `File "name" expired on YYYY-MM-DD; upload it again.` | The file was unused past its retention | `upload_api_file` again and use the new `fileId` in the request or upload step |
| `API file not found or not accessible: <id>` | The `fileId` is wrong, belongs to another test or app, or was deleted | `list_api_files(projectId, testId)` and use one of this test's ids; otherwise `upload_api_file(projectId, testId, path)` for this test |
| `testId is required.` (400) | `upload_api_file` without the test the file is for | Save the test first, then upload with its `testId` |
| `Test not found` (404) on an upload | The `testId` is wrong or belongs to another app | Use the id `save_test` returned, in the same `projectId` |
| `This run's input file "name" is no longer available; upload it again and run the test.` (409) | A rerun needs a file that was deleted or expired (only a rerun checks its input files) | Upload it again, update the request's `fileId` or the upload step's `files`, run the test again |
| `File is used by N test(s): names.` (409, at most 5 names, then `…`) | `delete_api_file` on a file a test still uses | `update_test` those tests to another file first, then delete |
| `File storage is unavailable.` (503) | The storage service is down or misconfigured | An environment problem: tell an admin; retry later |
| `No data moved for N ms.` | An upload or download stalled | Retry; check the network or the storage service |
| `The response is larger than N bytes.` | The response is over the response size limit | Test a smaller response; use `bodySize` on a ranged or smaller resource |
| `response cut at N bytes; turn on Save response as file to check its hash` | A `bodySha256` assertion on a response cut at the stored size | Set `saveResponse: true` on that request |
| `Stored as received, not masked.` | Note on a saved response file: nothing is hidden in it | Do not save a response that holds secrets; a person with access can download it |
