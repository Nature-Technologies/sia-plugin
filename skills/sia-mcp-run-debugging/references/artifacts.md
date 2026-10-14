# Screenshots and traces

`get_run` returns **signed** artifact links: they work without a login until they expire, so treat them as
short-lived credentials. Don't paste them into reports or tickets. If one has expired, call `get_run` again for
fresh links.

`<host>` is the ShipItAnyway host (the MCP URL without `/mcp`; include the base path if the server uses one).

## Screenshots

- Every step has one, named like `<runId>_a<attempt>_seg<segment>_step<N>.png`; the failing step ends in
  `_failed.png`. Login runs for identities save none.
- `stepResults[].screenshot` and `screenshots[]` hold `<name>?exp=…&sig=…`. Download:

```bash
curl -fsS -o step.png "https://<host>/api/screenshots/<name>?exp=…&sig=…"
```

Then view the image. Look at the failing step and the step before it: the page often went wrong one step earlier.

## Traces

`trace` is `{ available, downloadUrl, viewerUrl }` or `{ available: false, reason }`. Resumed runs (after a
wait) have one trace per segment in `traceSegments[].url`.

- **Humans:** open `https://<host><viewerUrl>` in a browser (Playwright trace viewer).
- **Agents:** download into an empty directory, unzip, and summarise with the bundled script (Node 18+):

```bash
mkdir -p /tmp/sia-trace && cd /tmp/sia-trace
curl -fsS -o trace.zip "https://<host><downloadUrl>"
unzip -oq trace.zip -d trace      # trace.trace, trace.network, trace.stacks, resources/
node <skill dir>/scripts/trace-summary.mjs trace          # add --all for every request
```

It prints failed API requests (static-asset failures counted, not listed), distinct console errors, Playwright
calls that errored (the platform's short selector probes counted, not listed), and the 10 slowest calls. URLs show `***` where an environment value (e.g. `BASE_URL`) was
masked.

### Reading the summary

- **403** on the API call behind the action: the user lacks permission (expected in a denied-role check, a bug
  otherwise).
- **401** mid-run: the session ended (logout elsewhere, expired identity).
- **429**: rate limited, usually the login limiter.
- **5xx**: server error: a site bug; note the URL and time.
- **No request at all** after a submit click (`--all`): the form blocked it client-side; look for a validation
  message in the screenshot.
- **Many static assets 404**: the site was mid-deploy or serves stale HTML; rerun before blaming the check.
- **Console errors** from the app's own code near the failing step often name the real bug.
- **Slow calls**: a step that took ~30 s usually shows `waitForSelector`/`expect` near 30000 ms; that call is what
  stalled.
- **Selector probes**: the platform tries candidate selectors with short (≤ 1 s) `waitForSelector` calls, and
  most of them fail by design. The script hides them; with `--all`, ignore them unless they are the last call
  before the failing step.

### Without Node

Each `*.network` and `*.trace` file is JSON, one object per line:
- network: `type: "resource-snapshot"`, `snapshot.request.method/url`, `snapshot.response.status`,
  `snapshot.time` (ms), `snapshot.startedDateTime`.
- trace: `before` (`callId`, `class`, `method`, `params.selector`, `startTime`) and `after` (`callId`,
  `endTime`, `error.message`) pairs; `console` (`messageType`, `text`, `location.url`).

```bash
jq -r 'select(.type=="resource-snapshot") | .snapshot | select(.response.status >= 400)
       | "\(.request.method) \(.response.status) \(.request.url)"' trace/*.network
jq -c 'select(.type=="after" and .error) | {callId, error: .error.message}' trace/trace.trace
```

Field names follow Playwright's trace format and can change between versions: if nothing matches, inspect one
line with `head -c 2000 trace/trace.trace`.
