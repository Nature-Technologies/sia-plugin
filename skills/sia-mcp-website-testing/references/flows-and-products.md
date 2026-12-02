# Products and flows

A **product** groups several apps (projects) in one organization, for example an admin portal and a dealer
portal. A **flow** is a test that belongs to the product, not to one app: it switches between apps and logins
in one run. Example: the admin creates a dealer, then the dealer signs in and sees their account.

Use a normal check when one app and one login are enough. Use a flow only when the test must cross apps or
logins.

If the server has products turned off, creating or recording a flow fails with
"Products are not enabled on this server (403)". Existing flows can still be read, edited and run.

## Orient

| Tool | Parameters | Returns |
|---|---|---|
| `list_organizations` | – | `{id, name}` of organizations you can see |
| `list_products` | `organizationId?` (defaults to the first organization) | products with their apps `{id, name}` |
| `get_product` | `productId` | the product's apps with their `startUrl` |
| `list_product_environments` | `productId` | product environments: `id, name, shareMode, sharedProjectIds, variableKeys` (values never returned) |
| `list_product_identities` | `productId` | product logins: `id, name, loginTest, appProjectIds, ttlMinutes`, and when each was last signed in per environment (session state never returned) |
| `list_flows` | `productId` | flows: `id, name, stepCount, environmentId, quarantined, lastRun` |
| `get_flow` | `flowId` | the full flow with its steps and indices |

`get_test`, `update_test` and `delete_test` refuse a flow id and name the flow tool to use instead.

## Product settings

| Tool | Parameters | Notes |
|---|---|---|
| `create_product_environment` | `productId, name (≤ 50), variables?` | Values are write-only. The environment is **not shared with any app until a person shares it** in the web app; until then checks of those apps cannot use it |
| `create_product_identity` | `productId, name, loginTestId, appProjectIds (≥ 1), loginDataCaseName?, ttlMinutes?, probeUrl?, probeSelector?` | A login used by the listed apps of the product. `loginTestId` is the check that signs in. `probeUrl` and `probeSelector` go together |

Every app a flow switches to must belong to the product, and every login must be available in it; saving
refuses the flow otherwise ("login … is not available in this product").

## Record a flow

```
start_flow_recording(productId, projectId=<first app>, identityId=<product login>, environmentId?, startUrl?, device?)
observe()                                   # read the page before acting
type / click / select / assert / wait ...   # the same tools as a normal recording
switch_session(projectId=<other app>, identityId=<other login>, startUrl?)
observe()
assert(...)
save_flow(name, goal)                       # finishes the recording and creates the flow
```

- `start_flow_recording` opens the first app already signed in as that login, and records the first
  `switchSession` step.
- `switch_session` records another `switchSession` step. Switching back to a login you used earlier resumes its
  last page, unless you give `startUrl`.
- `switch_session` works only in a flow recording; `save_test` refuses a flow recording, and `save_flow`
  refuses a normal recording.
- `validate_test` also works on a finished flow recording, but validation cannot sign in: the steps after a
  `switchSession` are skipped ("signing in is not available during validation"). So validation checks little
  in a flow: run it once with `run_flow` and read `get_run` before you call it done.

## Flow rules

- The **first step must be `switchSession`**.
- `durableWait` and `waitForSignal` are **not allowed** in flows: a flow never pauses, and a retry reruns the
  whole flow.
- A flow is AUTOMATED (default) or MANUAL. There is no HYBRID flow:
  - AUTOMATED flows hold no `manual` steps.
  - A MANUAL flow is followed by a person in a manual session in the web app (its `switchSession` steps
    included) and is never run automatically.
- Steps take the same `title`, `description` and `expectedResult` as checks, and the flow takes a `goal`. Write
  them with the same rules as `manual-and-hybrid.md`, including the rules against made-up content.

## Edit a flow

| Tool | Parameters | Notes |
|---|---|---|
| `create_flow` | `productId, name, goal?, mode? (AUTOMATED\|MANUAL), environmentId?, steps?` | Create from steps you already have (e.g. copied from `get_flow`). Prefer recording, so selectors come from real pages |
| `update_flow` | `flowId, ops?, name?, goal?, mode?, environmentId?` | Same `ops` as `update_test` (indices from `get_flow`, applied in order). `goal`/`environmentId` `null` clears. A concurrent save in the web app is retried once |
| `delete_flow` | `flowId` | |

## Run

| Tool | Parameters | Returns / notes |
|---|---|---|
| `run_flow` | `flowId, environmentId?, dataCaseIndex?` | `{runId, status}`. `environmentId` is a product environment. `dataCaseIndex` is required when the flow has test data cases. Follow the run with `get_run` |
| `trigger_product_run` | `productId, environmentId?, projectIds?, moduleIds?, identityId?, suiteId?` | Runs the checks of the product's apps as one batch: `{batchId, runIds, skipped}`. Checks of apps the environment is not shared with are skipped and listed in `skipped` with the reason. `identityId` keeps only checks whose default login is that one; `null` keeps only signed-out checks. When nothing can run you get `batchId: null` and the `skipped` list |

Read a batch with `get_run_batch(batchId)` and each run with `get_run`.
