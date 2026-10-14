# ShipItAnyway MCP tool reference

Tool names below are bare; your harness may prefix them (`mcp__shipitanyway__…`,
`mcp__plugin_sia_shipitanyway__…`). The server is the source of truth: if a parameter here disagrees with
the tool's schema, trust the schema.

## Discovery

| Tool | Parameters | Returns |
|---|---|---|
| `list_projects` | – | projects you can access |
| `list_environments` | `projectId` | environments with variable **keys** (values never returned) |
| `get_environment` | `environmentId` | one environment, keys only |
| `list_tests` | `projectId?` | `{id, name, url}` per check |
| `get_test` | `testId` | full check: steps (with indices), identity, retries, quarantine, data cases (secrets masked) |
| `list_suites` | `projectId` | suites with their check ids |
| `list_identities` | `projectId` | saved logins (session state never returned) |
| `list_fixtures` | `projectId` | uploadable files, for `upload` steps |

## Recording (one live browser session per MCP connection)

| Tool | Parameters | Notes |
|---|---|---|
| `start_recording` | `projectId, url, environmentId?, device?` | Starts a browser; `environmentId` resolves `{{VAR}}` in typed values |
| `observe` | – | Accessibility snapshot + screenshot of the current page; records nothing |
| `navigate` | `url` | Records a `goto` |
| `click` | `selector` | |
| `type` | `selector, value` | Records `fill`; `value` may be `{{VAR}}` |
| `select` | `selector, value` | Records `selectOption` |
| `upload` | `selector, fixtureId` | Fixture from `list_fixtures` |
| `assert` | `kind, selector?, expected?, attribute?, not?, exact?, nth?, timeout?` | kinds: visible, hidden, text, value, url, title, checked, count, attribute, enabled |
| `wait` | `for=selector\|url, selector?, url?, exact?, timeout?` | Records `waitForSelector` / `waitForURL` |
| `finish_recording` | – | Stops the browser, returns the recorded steps |
| `validate_test` | – | Replays the finished recording; reports bad selectors. Call after `finish_recording`, before `save_test` |
| `save_test` | `name, environmentId?, device?` | Finishes an active recording automatically and creates the check |

Every recording action returns the new page view: read it before the next action.

## Editing checks

| Tool | Parameters | Notes |
|---|---|---|
| `update_test` | `testId, ops?, name?, url?, environmentId?, identityId?, device?, retryCount?, retryBackoffMs?, quarantined?` | `ops`: `insert{index,step}`, `replace{index,step}`, `delete{index}`, `move{from,to}`, applied in order. `identityId`/`environmentId` `null` clears. `retryCount` 0–3 |
| `delete_test` | `testId` | |
| `set_test_data_case` | `testId, name, variables?, deleteKeys?, secretKeys?, enabled?` | Creates or updates a data case; secret keys are encrypted and never returned |
| `delete_test_data_case` | `testId, name` | |
| `accept_healed_selector` | `runId, stepIndex` | Writes a selector the run healed back into the check (see the debugging skill) |

## Identities (saved logins)

| Tool | Parameters | Notes |
|---|---|---|
| `create_identity` | `projectId, name, loginTestId, loginDataCaseName?, ttlMinutes?, probeUrl?, probeSelector?` | `probeUrl` and `probeSelector` are set together or not at all |
| `update_identity` | `identityId` + any of the above | |
| `invalidate_identity` | `identityId, environmentId?` | Forces a fresh login next run; also clears a recent failed-login marker |

## Running

| Tool | Parameters | Notes |
|---|---|---|
| `trigger_run` | `environmentId, testId \| suiteId, identityId?, ci?{repo, sha, ref?, prNumber?, runUrl?}` | `ci` links runs to a commit; suite runs post a GitHub status when the project has a token |
| `list_runs` | `projectId, status?, trigger?, since?, testId?, limit?, cursor?` | status: PENDING, RUNNING, SUSPENDED, PASSED, FAILED, ERROR, CANCELLED |
| `get_run` | `runId` | Full evidence; see the debugging skill |
| `get_run_batch` | `batchId` | A batch of runs (e.g. one per data case) |
| `cancel_run` | `runId` | Paused/queued: ends now. Running: stops before its next step (`requested`). Ends FAILED with `cancelledBy` |
| `resume_run` | `runId, signal?, data?` | Delivers a signal (or ends a durable wait now); `data` is ≤ 20 flat string keys |
| `get_resume_url` | `runId` | Reveals a live resume credential: only to hand to an external system |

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
