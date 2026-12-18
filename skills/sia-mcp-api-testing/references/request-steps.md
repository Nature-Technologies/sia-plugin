# Request steps

A request step is a step with `action: "request"`. The server is the source of truth: if a field here disagrees
with the tool's schema, trust the schema. Deep checks (templates, JSON paths, patterns, JSON Schema, limits) run on
the backend, which answers 400 on save or send with the reason.

```json
{
  "action": "request",
  "title": "Get the new order",
  "description": "Reads the order the previous request created",
  "expectedResult": "200 with the order; status is pending and qty is 1",
  "request": { "method": "GET", "url": "/orders/{{orderId}}", "auth": { "type": "bearer", "token": "{{API_TOKEN}}" } },
  "assertions": [
    { "type": "status", "op": "equals", "expected": 200 },
    { "type": "body", "path": "$.status", "op": "equals", "expected": "pending" }
  ],
  "extract": [{ "name": "orderTotal", "from": "body", "path": "$.total", "expectType": "number" }]
}
```

A request step has no `selector`, `value`, `expected`, `frame` or `options`.

## People fields

| Field | Rule |
|---|---|
| `title` | Required when you save over MCP. Verb + thing: "Create an order", "Delete the test order" |
| `description` | One sentence: what it sends and why |
| `expectedResult` | What the response should show, from an observed response or a spec. Stored with the run's exchange for the Compare step. Max 2000 characters |

## `request`

| Field | Values |
|---|---|
| `method` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS` |
| `url` | A path joined to the test's base URL (`/orders/{{orderId}}`) or a full `http(s)` URL, which ignores the base URL |
| `query`, `headers` | Lists of `{key, value, enabled?}`; `enabled: false` keeps a row without sending it. App default headers (`apiSettings.headers`) are added when the request has no enabled header of that name |
| `body` | `{type: "none"}`, `{type: "json", text}` (JSON as text), `{type: "form", fields}`, `{type: "multipart", fields}` (a field may carry `file: {name, fileId?}`: an API file id this test uploaded with `upload_api_file(projectId, testId, path)`, or `{{VAR}}` from a data case), `{type: "file", fileId, contentType?}` (the whole body is the file, one of this test's files; `fileId` may be `{{VAR}}` from a data case; an id kept only in an environment variable is not protected from deletion or expiry), `{type: "raw", text, contentType}` |
| `auth` | `{type: "none"}`, `{type: "bearer", token}`, `{type: "basic", username, password}`, `{type: "apiKey", in: "header" \| "query", name, value}`. Values are `{{VARS}}`, never literals. There is no Login auth |
| `timeoutMs` | At least 100; capped by the server (default cap 120000). Unset: the app's `apiSettings.timeoutMs`, else the server default (30000) |
| `saveResponse` | `true` stores the final response body as a run file, saved with the run (kept unmasked: a person with access can download it from the run). It is not an API file: `list_api_files` does not list it. Unset: not stored |
| `followRedirects` | Unset: the app's `apiSettings.followRedirects`, else redirects are followed (at most a few; https to http is refused) |

## `assertions` (at most 50 per request)

| `type` | Fields | Notes |
|---|---|---|
| `status` | `op`: `equals` \| `oneOf` \| `between`; `expected`: a code or a list of codes | `between` takes `[low, high]` |
| `time` | `op`: `lessThan`; `expected`: ms | Response time |
| `header` | `name`, `op`: `exists` \| `equals` \| `contains`, `expected?` | Header names are case-insensitive |
| `body` | `path` (starts with `$`, e.g. `$.items[0].id`), `op`, `expected?`, `tolerance?` | `op`: `equals`, `contains`, `exists`, `notExists`, `type`, `matches` (a pattern, text values only), `gt`, `gte`, `lt`, `lte`, `between` (`[low, high]`), `approx` (with `tolerance`) |
| `text` | `op`: `contains` \| `notContains`; `expected` | The raw body text |
| `schema` | `schema`: a JSON Schema as JSON text | The whole body against the schema |
| `bodySize` | `op`: `equals` \| `lessThan` \| `between`; `expected`: bytes, or `[low, high]` for `between` | Counted over every byte received, so it works for downloads |
| `bodySha256` | `op`: `equals`; `expected`: 64 hex characters or a `{{var}}` | Hash of the whole body. When the response was cut at the size limit: "response cut at N bytes; turn on Save response as file to check its hash" |

Assert what you observed: the status, the fields that carry the meaning, their types. Do not assert the whole body,
timestamps or generated ids by value.

## `extract` (at most 20 per request)

| Field | Values |
|---|---|
| `name` | `^[A-Za-z_][A-Za-z0-9_]{0,63}$`; later requests use it as `{{name}}` |
| `from` | `body` (with a JSON `path`), `header` (`path` is the header name), `status` |
| `secret` | `true` for tokens and personal data: masked in results and evidence, sealed in `send_api_request` results |
| `expectType` | `string`, `number`, `integer`, `boolean`, `object`, `array`: the extract fails when the value has another type |
| `pattern` | Optional: the value must match it |

A cleanup request (`runAlways: true`) cannot extract values.

## Other step fields

| Field | Meaning |
|---|---|
| `runAlways` | A cleanup request: runs after the others, pass or fail (also after a cancel, before a retry). Never changes the result |
| `pollUntilPass` | `{maxTries, intervalMs}`: send again until the assertions pass. `maxTries` at least 2 (server cap, default 30); `intervalMs` 250–30000 |
| `disabled` | Kept but not sent |

## Variables

- `{{NAME}}` resolves from values extracted by earlier requests, the test data case or the environment. `{{RUN_ID}}` is unique per attempt: use it to name what the test creates.
- An unknown variable fails the request: `{{X}} is not set.` Set it in the environment or a data case.
- The base URL usually is `{{API_BASE_URL}}`, set per environment.

## Network and limits

- Private, loopback, link-local and cloud metadata addresses are blocked unless the environment has
  `allowPrivateNetwork: true` **and** the server allows it; then the error is "… is not allowed: private, loopback,
  link-local and cloud metadata addresses are blocked."
- Self-signed TLS fails unless the environment has `allowSelfSignedTls: true`.
- Server limits (defaults; an operator may change them): 50 requests per test, request body 1 MB, response 5 MB,
  stored body 256 KB per exchange (longer bodies are cut and marked `truncated`).
