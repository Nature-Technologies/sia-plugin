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
| `list_products` | `organizationId?` (defaults to the first organization) | products with their apps `{id, name, description}` |
| `get_product` | `productId` | the product's `description` and its apps with `description` and `startUrl` |
| `list_product_environments` | `productId` | product environments: `id, name, shareMode, sharedProjectIds, variableKeys` (values never returned) |
| `list_product_identities` | `productId` | product logins: `id, name, loginTest, appProjectIds, ttlMinutes`, and when each was last signed in per environment (session state never returned) |
| `list_flows` | `productId` | flows: `id, name, goal, description, missingText, stepCount, environmentId, quarantined, lastRun` (`missingText` counts the pieces of text still empty) |
| `get_flow` | `flowId` | the full flow with its steps and indices |

`get_test`, `update_test` and `delete_test` refuse a flow id and name the flow tool to use instead.

## Create an app or a product

Apps and products carry a **description** that says what they are for. You write it when you create them,
without being asked, from the system model's `## Purpose` section (`.sia/system-model.md`). No model yet: run
the light pass of **sia-system-model** first (roles + capabilities, from the live site and any repo), write
`## Purpose`, then create.

| Tool | Parameters | Notes |
|---|---|---|
| `create_product` | `name, description, organizationId?` | `description` required. `organizationId` only if you belong to several organizations |
| `create_app` | `name, description, startUrl?, productId?, organizationId?` | `description` required. `productId` puts the app inside that product. Organization: `organizationId` if given, else the product's, else your only one (with several and neither given, it asks for `organizationId`). If the start URL or the product link fails, the app still exists: the result says so (`warning`); do **not** call `create_app` again, fix that step in SIA |
| `update_product` | `productId, description, overwrite?` | Description only |
| `update_app` | `projectId, description, overwrite?` | Description only |

Rules: the update tools refuse an existing description unless `overwrite: true` (set it only when the user asked
you to rewrite that one). They never change names, keys or the "steps must have titles" setting: that stays a
person's call. Good description: "Online shop where customers browse products and pay by card; staff manage
orders." Bad: "Shop app". The tools need `project:manage` / `products:manage`. With the plugin preset they are
usually not in your tool list at all: treat a missing tool exactly like the "ask an admin to add it" error. Tell
the user once what to add, keep the Purpose text in the model file, and carry on with the checks (see SKILL.md).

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
type / click / select / assert / wait ...   # the same tools as a normal recording, each with a title and a description
switch_session(projectId=<other app>, identityId=<other login>, startUrl?, title="Switch to the dealer portal", description="Continues as the dealer in the dealer app")
observe()
assert(..., title="Check the new dealer is listed", description="The dealer created above appears in the list")
save_flow(name, goal, description)         # finishes the recording and creates the flow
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
- Steps take the same `title`, `description` and `expectedResult` as checks, and the flow takes a `goal` and a
  `description` (both required to create it). Write them always, as you record, with the same rules as
  `manual-and-hybrid.md`, including the rules against made-up content. A `switch_session` title names the
  person and app: "Switch to the dealer portal", not "Switch session".
- If the product requires step titles, saving a flow with a new or changed step lacking one fails: "Steps 3, 5 need
  a title (this product requires step titles)". A flow recording never hits this (the recorder titles its first
  switch "Start as <login> in <app>"); for `create_flow` / `update_flow`, add the titles and save again.

## Edit a flow

| Tool | Parameters | Notes |
|---|---|---|
| `create_flow` | `productId, name, goal, description, mode? (AUTOMATED\|MANUAL), environmentId?, steps?` | `goal` and `description` required; every step needs a `title`. Create from steps you already have (e.g. copied from `get_flow`). Prefer recording, so selectors come from real pages |
| `update_flow` | `flowId, ops?, changeNote?, name?, goal?, description?, mode?, environmentId?, quarantined?, retryCount?, retryBackoffMs?` | Same `ops` as `update_test`, including `describe` (indices from `get_flow`, applied in order; `insert`/`replace` need a `title`). `goal`/`description`/`environmentId` `null` clears; never clear text you did not write. Editing a flow: fill its empty goal, description and step text in the same call (one version). `quarantined: true` runs but never fails suites, CI or alerts. `retryCount` (0-3) reruns the whole flow after a failure; `retryBackoffMs` waits between retries. A concurrent save in the web app is retried once |
| `delete_flow` | `flowId` | |

## Run

| Tool | Parameters | Returns / notes |
|---|---|---|
| `run_flow` | `flowId, environmentId?, dataCaseIndex?` | `{runId, status}`. `environmentId` is a product environment. `dataCaseIndex` is required when the flow has test data cases. Follow the run with `get_run` |
| `trigger_product_run` | `productId, environmentId?, projectIds?, moduleIds?, identityId?, suiteId?` | Runs the checks of the product's apps as one batch: `{batchId, runIds, skipped}`. Checks of apps the environment is not shared with are skipped and listed in `skipped` with the reason. `identityId` keeps only checks whose default login is that one; `null` keeps only signed-out checks. When nothing can run you get `batchId: null` and the `skipped` list |

Read a batch with `get_run_batch(batchId)` and each run with `get_run`.
