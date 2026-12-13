# API test patterns

Each recipe lists request steps in order. Every step also gets a `title`, a `description` and an `expectedResult`
written from the response you observed with `send_api_request`; they are shortened here.

## Login token chained into bearer auth

API tests never use a saved login. Sign in with a request and extract the token as a secret:

1. **Sign in** — `POST /auth/login`, body `{type: "json", text: "{\"email\":\"{{API_USERNAME}}\",\"password\":\"{{API_PASSWORD}}\"}"}`;
   assert `status equals 200`, `body $.token exists`; extract `{name: "token", from: "body", path: "$.token", secret: true, expectType: "string"}`.
2. **Every later request** — `auth: {type: "bearer", token: "{{token}}"}`.

While trying requests, `send_api_request` returns the token sealed: pass the returned `variables` to the next send as
they are. A static API token needs no login request: `auth: {type: "bearer", token: "{{API_TOKEN}}"}`.

## CRUD with cleanup

1. **Create** — `POST /orders` with `"name":"sia-{{RUN_ID}}"`; assert `status equals 201`; extract `orderId` from `$.id`.
2. **Read** — `GET /orders/{{orderId}}`; assert `status equals 200`, `body $.name equals "sia-{{RUN_ID}}"`.
3. **Update** — `PATCH /orders/{{orderId}}`; assert the status and the changed field.
4. **Delete** — `DELETE /orders/{{orderId}}`; assert `status oneOf [200, 204]`.
5. **Read the deleted order** — `GET /orders/{{orderId}}`; assert `status equals 404` (a negative).
6. **Clean up** — `DELETE /orders/{{orderId}}` with `runAlways: true`; assert `status oneOf [200, 204, 404]`, so it
   passes whether or not step 4 ran.

`{{RUN_ID}}` keeps parallel runs and retries from colliding. Writes need an environment that is not `protected` and
not `isProduction`.

## Polling an async job

1. **Start the export** — `POST /exports`; assert `status equals 202`; extract `jobId`.
2. **Wait for the export** — `GET /exports/{{jobId}}` with `pollUntilPass: {maxTries: 20, intervalMs: 3000}`; assert
   `body $.state equals "done"`. Tries end when the assertions pass; the last try's result counts.

Never use a fixed wait in an API test; polling ends as soon as the job is done.

## Schema assertion

When the user gave a spec (or an import made one), add `{type: "schema", schema: "<JSON Schema as text>"}` next to the
status. Keep one or two value assertions on the fields that carry the meaning: a schema proves shape, not values.

## Negatives

Pair each happy path with what the API must refuse, each with its error body asserted as observed:

| Case | Typical request | Assert |
|---|---|---|
| No auth | the request with `auth: {type: "none"}` | `status equals 401` and the error message seen |
| Bad input | a required field missing or of the wrong type | `status equals 400` (or 422) and the field named in the error |
| Not found | an id that does not exist (`/orders/sia-missing-{{RUN_ID}}`) | `status equals 404` |
| Forbidden | a token of a user without the right | `status equals 403` |

## Data cases

One test, several inputs: `set_test_data_case(testId, name, variables, secretKeys?)` per case, and use the keys as
`{{VARS}}` in the requests. Each enabled case is its own run. Secret values (`secretKeys`) are encrypted and never
returned; `send_api_request(testId, dataCaseName)` sends with a case's values without showing them.
