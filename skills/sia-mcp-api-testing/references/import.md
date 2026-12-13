# Importing API tests

`import_api_tests(projectId, source, text, groupBy?, schemas?, create?)`

| `source` | `text` |
|---|---|
| `openapi` | An OpenAPI 3.0 / 3.1 or Swagger 2.0 document, JSON or YAML |
| `postman` | A Postman collection v2.1 (or v2.0), JSON |
| `curl` | One cURL command (browser "Copy as cURL", bash or cmd, Postman, API docs) |
| `sia` | A SIA API test JSON file (from Export JSON in the web app) |

Always preview first: `create: false` returns the drafts, each with `notes` (what was not imported) and `issues` (why
it would not save). Then call again without `create: false`: it creates every draft without issues (at most 20 per
call) as a new version with source IMPORT, and returns `created` (ids and notes) and `notCreated` (names and why). A
call that hit the cap lists the rest in `notCreated`: import them in another call.

## What an import gives you, and what you add

- **OpenAPI:** one test per tag (`groupBy: "tag"`, default) or per operation (`groupBy: "operation"`). The base URL is
  the document's first server; a relative server or none becomes `{{API_BASE_URL}}…`. Path parameters become
  variables in capitals (`/pets/{petId}` → `/pets/{{PET_ID}}`). Credentials are never copied: bearer / OAuth2 become
  `{{API_TOKEN}}`, basic `{{API_USERNAME}}` / `{{API_PASSWORD}}`, an API key `{{API_KEY}}`. Each request asserts the
  lowest documented 2xx status, plus a JSON Schema assertion from the response schema unless `schemas: false`. Titles
  come from the summary, the operationId, or method and path.
- **Postman:** one test per folder that holds requests (requests at the root go under the collection name), in file
  order, keeping `{{variables}}`; a `{{baseUrl}}/…` keeps `{{baseUrl}}` as the base URL. Pre-request and test scripts
  never run here: each is listed in `notes`, so write its checks as assertions yourself.
- **cURL:** the URL's origin becomes the base URL, the path the request URL. `-u` and `Authorization` headers become
  basic or bearer auth: replace the literal value with a `{{VAR}}` before you save or run.
- **SIA JSON:** the test as exported.

After an import:
1. Set every variable the preview lists in an environment or a data case.
2. Rename each created test `[DRAFT] <name>` and `update_test(testId, quarantined: true)`.
3. Send each request once (`send_api_request`) and, from the response, add the assertions that matter and the
   `title`, `description` and `expectedResult` with `update_test` `describe` ops (imports carry no expected result).
4. Prove, compare and promote as in the skill workflow.
