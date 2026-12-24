---
name: sia-mcp-api-testing
description: Use when testing an HTTP API with the ShipItAnyway MCP (tools such as send_api_request, save_test with request steps, import_api_tests, get_run_exchanges; named mcp__shipitanyway__* or mcp__plugin_sia_shipitanyway__* depending on the harness) — writing API tests from an OpenAPI/Swagger file, a Postman collection, a cURL command or by trying requests, chaining a login token into later requests, CRUD with cleanup, polling an async job, schema checks, and comparing each request's expected result with what the API answered. Also use for "test this endpoint", "write API tests", "import my OpenAPI spec". For browser pages use sia-mcp-website-testing; for a failed API run use sia-mcp-run-debugging.
---

# Testing an HTTP API with the ShipItAnyway MCP

An SIA **API test** is a check whose steps are all **request steps** (`action: "request"`): each sends one HTTP
request, checks the response and can extract values for later requests. It runs on the worker with no browser.
A test is either browser or API, never both: steps are all requests or none are.

References (read when needed):
- `references/request-steps.md`: the request step: request, auth, body, assertions, extract, variables, limits.
- `references/patterns.md`: recipes: login token chained into bearer auth, CRUD with cleanup, polling an async job,
  schema assertion, data cases.
- `references/import.md`: importing OpenAPI / Swagger, Postman, cURL and SIA JSON with `import_api_tests`.

Pages a person uses → **sia-mcp-website-testing**. An app with both a UI and an API: browser checks for what people
do, API tests for the contract (status, body, errors, auth). A failed or slow API run → **sia-mcp-run-debugging**.
If `.sia/system-model.md` exists, build its check-plan rows whose type is API and record each saved test id there.

## Files

Send a file as a request body, or check what a response returns, with the API file store. Each file belongs to one
test: only that test can send it (plus older "app files" from before files were per test).
1. Save the test first (`save_test`), so it has an id. A file cannot be uploaded for an unsaved test.
2. `upload_api_file(projectId, testId, path)` streams a file for that API test and waits until it is ready. `path` is on
   the MCP server's disk and must be inside the `uploads` folder of the MCP server package (`mcp-server/uploads`;
   `/app/mcp-server/uploads` in Docker): the user copies or mounts the file there, or uploads it in the web app. It
   returns `fileId`, `size`, `sha256`. `list_api_files(projectId, testId)` shows that test's files (and the app's
   older shared files); without `testId` it lists every file in the app. `get_api_file(projectId, fileId)` shows
   which tests use a file.
3. Use the id in that same test (`update_test`): body `{type: "file", fileId, contentType?}` sends the file as the
   whole body; a multipart field carries `file: {name, fileId}` beside its `key` (the id may be a `{{VAR}}`, so one
   test runs with another file per data case). Another test's file id is refused on save and at run time ("API file
   not found or not accessible: <id>"): upload the file again for this test. Keep file ids in the request or the
   test's data cases: an id kept only in an environment variable is not protected from deletion or expiry.
4. To try a request that sends a stored file with `send_api_request`, pass that test's `testId`; without it only the
   app's older shared files can be sent.
5. Check a download with `bodySize` and `bodySha256` assertions (the hash comes from the file you uploaded or from the
   spec, never a guess). `saveResponse: true` stores the response body as a run file with the run (unmasked, a person can download it from
   the run; it is not an API file and `list_api_files` does not show it).
6. `delete_api_file` is refused while a test uses the file ("File is used by n test(s): names."); edit those tests
   first. A file expires after a period of no use: the run fails with "File "name" expired on YYYY-MM-DD; upload it
   again."; upload again and use the new id. Duplicating a test copies its files to the copy; deleting a test deletes
   its files.

If `upload_api_file` fails while completing, the upload is not aborted (it may still finish): check `get_api_file` before uploading again.

Never put a secret or personal data in an uploaded file you do not need; files are stored as received.

## Never make things up

An expected status, body value, header or message comes only from:
1. a response you saw with `send_api_request` (quote it exactly),
2. an API document or spec the user gave you (OpenAPI, Postman, docs), or
3. the API's source code.

Anything else is `[UNVERIFIED]`: write it so, ask, and leave the assertion out. Never assert a value you guessed.
When a response disagrees with the spec, that is a finding to report, not something to fix in the test.

## Write the words, by default

Same rules as browser checks (see sia-mcp-website-testing "Write the words, by default"), without being asked:

| What | You write |
|---|---|
| The test (`save_test`, `import_api_tests` results) | `goal` (what it proves) and `description` (what it does). Both are required on `save_test` |
| Every request step | `title` (required: verb + thing, "Create an order", "Get the new order"), a `description` (one sentence: what it sends and why) and an `expectedResult` |
| `expectedResult` | What the response should show, in plain words, written **from the response you observed** or the spec: "201 with the new order id; status is pending". Max 2000 characters |

A run stores each request's `title` and `expectedResult` with its exchange, so a person (or you) can compare them
with what the API answered. An `expectedResult` you could not base on an observed response or a document stays blank
and goes in your report.

## Workflow

1. **Orient** (never guess ids)
2. **Prepare** the environment (base URL and secrets as variables)
3. **Try** each request with `send_api_request`
4. **Save** the test (or import it)
5. **Prove** it with runs
6. **Compare** each expected result with the exchange
7. **Clean up and report**

### 1. Orient

- `list_projects` → the app id and its `apiSettings` (the app's API defaults: `baseUrl`, `timeoutMs`,
  `followRedirects`, default `headers`). A request that sets none of these gets the app's value.
- `list_environments(projectId)` → environment ids, variable **keys** (never values) and the flags an API test meets:
  - `protected: true`: a write request (POST, PUT, PATCH, DELETE) is refused over MCP; a person confirms it in the
    web app. Test writes elsewhere.
  - `isProduction: true`: never send writes there.
  - `allowPrivateNetwork`: private and loopback hosts (localhost, 10.x, 192.168.x) are reachable only when true.
  - `allowSelfSignedTls`: self-signed certificates are accepted only when true.
  Only a project admin changes these flags, in the web app, never through MCP.
- `list_tests(projectId)` → each test's `engine` (`API`, `BROWSER` or `UI`). Read a similar API test with `get_test` first and
  reuse its base URL, auth and variables.
- `find_missing_text(projectId)` as in the website skill: fill the gaps in what you touch.
- The server shows only the tools your token allows. `send_api_request`, `import_api_tests`, `upload_api_file` and `delete_api_file` need `checks:edit`; `list_api_files` and `get_api_file` need `checks:read`;
  `get_run_exchanges` needs `runs:read`. If one is missing, say so once and continue with what you have.

### 2. Prepare

- The test's base URL is `{{API_BASE_URL}}` unless the app's `apiSettings.baseUrl` says otherwise. Set the real host as
  the `API_BASE_URL` variable of each environment (`create_environment` / `set_environment_variables`), so one test
  runs against staging and production hosts alike.
- Credentials are variables too: `API_TOKEN`, `API_USERNAME`, `API_PASSWORD`, `API_KEY`. Never put a literal token,
  password or personal data in a step, a test name or chat.
- **No Login auth.** API tests never use a saved login (identity). To sign in, send the login request and extract the
  token (`references/patterns.md`, "Login token").

### 3. Try each request

```
send_api_request(projectId, environmentId, baseUrl="{{API_BASE_URL}}",
  step={ action: "request", title: "Create an order", request: { method: "POST", url: "/orders",
         body: { type: "json", text: "{\"sku\":\"SKU-1\",\"qty\":1}" }, auth: { type: "bearer", token: "{{API_TOKEN}}" } },
         assertions: [{ type: "status", op: "equals", expected: 201 }],
         extract: [{ name: "orderId", from: "body", path: "$.id" }] })
```

- The result shows the masked request, the response, each assertion's result and the extracted values. Nothing is
  saved. 30 sends a minute.
- Read the response before writing the assertions and the `expectedResult`: assert what you saw (status, the fields
  that matter, their types), not the whole body.
- Chain requests: pass the `variables` the previous send returned, exactly as returned, to the next send. A secret
  extract comes back sealed; pass the sealed value back as is: you never see the secret. A sealed value lasts 30
  minutes; after that, send the request that extracts it again.
- For a test that already has data cases, `testId` + `dataCaseName` sends with that case's values (secrets stay on
  the server).
- A write on a `protected` environment is refused (409, "… is a protected environment and this test writes …"):
  use another environment, or ask a person. `trigger_run` refuses such a test there too; only a person confirms it, in
  the web app. A test with only GET requests runs anywhere.

### 4. Save

**From the requests you tried:**
```
save_test(projectId, url="{{API_BASE_URL}}", name, goal, description, environmentId,
          steps=[ ...every request step, each with title, description, expectedResult ])
```
- `url` is the test's base URL; `projectId` and `url` are required with `steps`. Every step must be a request step.
- `save_test` with steps saves the test **as it is**: not quarantined, no `[DRAFT] ` prefix, no run started. So for
  the draft cycle, name it `[DRAFT] <name>` yourself, then `update_test(testId, quarantined: true)` before the first
  run.
- A save is refused with the reason (bad JSON path, an unsafe pattern, a mixed browser/API test, a request over a
  limit). Fix the step and save again.

**From a file:** `import_api_tests(projectId, source, text, create: false)` previews; read every draft's `issues` and
`notes`, then call again without `create: false` to create up to 20 tests. See `references/import.md`. Imported tests
get no `expectedResult`: send each request once, then fill `title`, `description` and `expectedResult` from the
response with `update_test` `describe` ops. Rename them `[DRAFT] …` and quarantine them as above.

**Edit** with `update_test(testId, ops=[...])` like any check: `insert`, `replace` (request steps, with a title),
`describe` (title / description / expectedResult only), `delete`, `move`. Indices are 0-based, as in `get_test`.

### 5. Prove

- `trigger_run(environmentId, testId)` → run id; `get_run(runId)` for the status and each assertion's result;
  `get_run_exchanges(runId)` for every request and response (masked) with its `title` and `expectedResult`.
- Fix from the evidence (`sia-mcp-run-debugging`, "API runs") with `update_test`, and run again.
- After two passes in a row, promote: `update_test` with the name without `[DRAFT] ` and `quarantined: false`.
- After 3 failed rounds, `delete_test` it and report why. Never add a `[DRAFT]` test to a suite.

### 6. Compare

After a run, for each request, read its `expectedResult` next to its exchange in `get_run_exchanges`:
- **They agree:** nothing to do.
- **They disagree, the run passed:** the assertions miss what the expected result says. Add the missing assertion
  (status, a body field, a header) when the response is right; when the API is wrong, report it as an API bug.
- **They disagree, the run failed:** sort it as a test bug, an API bug or an environment problem
  (sia-mcp-run-debugging).

A mismatch is a finding. Never rewrite an `expectedResult` to match a response without saying so in your report, and
never rewrite a person's text unless the user asked (the `describe` op refuses non-empty text without
`overwrite: true`; do not set it on your own).

If `get_run_exchanges` answers `{expired: true}`, the bodies are gone after retention: compare with the assertion
results in `get_run` only, and run again for fresh evidence.

### 7. Clean up and report

- Delete scratch tests and environments you created; anything the test creates is deleted by its own cleanup
  request (`runAlways: true`).
- Report per test: id, what it covers, last run id + status, each Compare finding (request, expected, actual,
  your sort), and every `[UNVERIFIED]` item as a question.

## An API test is done when

- [ ] Every request asserts its **status** and the body fields that matter (or a `schema` assertion), not only that it
      answered.
- [ ] No literal secret anywhere: tokens, passwords and keys are `{{VARS}}`; extracted tokens are `secret: true`.
- [ ] Anything it creates is named with `{{RUN_ID}}` and removed by a `runAlways` cleanup request.
- [ ] Asynchronous work (a job, an export, an email queue) is awaited with `pollUntilPass`, never a fixed wait.
- [ ] Each happy path has at least one negative request: a 4xx for missing auth, bad input or a missing item, with the
      error body asserted as observed.
- [ ] No writes on a `protected` or `isProduction` environment.
- [ ] No Login auth (it was removed; a request still holding it fails with "Login auth was removed from API tests;
      set this request's Auth to Bearer, Basic or API key.").
- [ ] `goal`, `description`, and every request's `title`, `description` and `expectedResult` are written; blanks are
      listed in the report.
- [ ] It passed twice in a row, and the Compare step found no unexplained mismatch.
