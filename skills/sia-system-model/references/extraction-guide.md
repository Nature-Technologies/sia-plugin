# Where each element hides

Start at the edges a user touches (routes, navigation, UI text), then follow inward only as far as needed to
learn an outcome or a rule. Search, don't read whole trees: `rg` for the patterns below.

## In a codebase

### Find the stack first

`package.json`, `requirements.txt`/`pyproject.toml`, `Gemfile`, `composer.json`, `go.mod`, `pom.xml`/
`build.gradle`, `*.csproj`. Note frontend and backend separately; a monorepo can have several apps.

### Roles

| Look for | Patterns |
|---|---|
| Role enums and constants | `enum Role`, `ROLE_`, `roles:`, `isAdmin`, `hasRole`, `can(`, `ability` |
| Route guards / middleware | `requireAuth`, `@PreAuthorize`, `@login_required`, `permission_classes`, `authorize`, `before_action`, `[Authorize(Roles=` |
| Policy files | `policies/`, `permissions.*`, `abilities.*`, `rbac.*`, `casl` |
| Tenancy | `tenantId`, `organizationId`, `orgId`, `workspaceId` in queries: implies ROLE-outsider checks |
| Seeds / fixtures | role names only, never their passwords |

### Entities and fields

| Stack | Where |
|---|---|
| Prisma / TypeORM / Sequelize / Drizzle | `schema.prisma`, `@Entity`, `define(`, `pgTable(` |
| Django / Rails / Laravel | `models.py`, `app/models/`, `database/migrations` |
| Spring / .NET | `@Entity`, `DbSet<`, `DbContext` |
| No ORM | migrations, SQL DDL, API response types, OpenAPI/GraphQL schema |

Keep only fields a user sees: check the UI components or API responses that display them. A field in the table
but never rendered is not part of the model.

### Screens

| Stack | Where |
|---|---|
| React Router / Vue Router / Angular | `createBrowserRouter`, `<Route path=`, `routes: [`, `RouterModule.forRoot` |
| File-based (Next, Nuxt, SvelteKit, Remix, Astro) | `app/**/page.*`, `pages/**`, `src/routes/**` |
| Server-rendered | `urls.py`, `config/routes.rb`, `routes/web.php`, `@GetMapping`, controllers returning views |
| Navigation | sidebar/header/menu components: gives "reached from" and which roles see each link |

### Capabilities and outcomes

- Mutating API handlers (`POST|PUT|PATCH|DELETE`, GraphQL mutations, form actions, server actions): one
  capability candidate each. Then find the UI control that calls it (button label, form) and what the UI does
  after success (toast text, redirect, list refresh). That is the observable outcome.
- Success and error strings: `toast`, `message.success`, `notify`, `flash`, `t('…')` keys with their
  translation files (`locales/`, `i18n/`, `*.json`). Real text gives assertable outcomes and selectors.

### States

Status enums (`status`, `state`, `stage`), state machines (`xstate`, `aasm`, `django-fsm`, `transitions`), and
`if (x.status === …)` guards in handlers: each guard is a transition rule. Badge/label components show how
each state is displayed.

### Rules

| Kind | Where |
|---|---|
| Validation | `zod`, `yup`, `joi`, `class-validator`, `pydantic`, Django forms/serializers, Rails `validates`, `[Required]`, HTML `required`/`min`/`max`/`pattern` |
| Uniqueness | `@unique`, `unique=True`, `UNIQUE`, plus the handler's error message on conflict (often 409) |
| Limits and quotas | rate limits, `MAX_`, plan/tier checks, pagination sizes |
| Permissions | guards and policies above: these feed the role × capability matrix |

Record the message a user sees. A rule enforced only server-side with a generic error is still a rule; note the
generic message, it may itself be a finding.

### External touchpoints

`sendMail`, `nodemailer`, `resend`, `sendgrid`, `twilio`, `stripe`, `paypal`, OAuth/OIDC providers
(`passport`, `next-auth`, `msal`), `webhook`, cron/queue jobs (`cron`, `bullmq`, `celery`, `sidekiq`,
`@Scheduled`), `expiresAt`, `ttl`. Each becomes an `EXT-` row with the SIA approach: signal, durable wait,
identity (for OAuth logins), or "not checkable" (e.g. a real card charge without a test mode).

### Hand-offs

A hand-off is where one app's action shows up in another app. Look for:
- An entity written by one app's routes and read by another app's screens (a shared API or DB model).
- Emails or notifications sent to another role.
- Status changes that another app shows.

Record each as `HOF-`: from app · role · action, to app · role · observable outcome. Each gets at least one positive and one negative flow (or a negative with `n/a: <why>`).

### Test data

List the variable and identity names the checks need (never values) and for each: the app, the role it plays,
and what writing may create or change. Mark **may write** `no` unless the user already said yes.

## In requirement documents

- **Roles**: the "As a …" of user stories, personas, permission tables.
- **Entities**: recurring nouns users act on. Merge synonyms ("client"/"customer") and note the merge.
- **Capabilities**: verbs in stories and acceptance criteria. "As a customer I can cancel an order" →
  `CAP-order-cancel`.
- **Rules**: "must", "only", "cannot", "at most", "unless", numbers and limits.
- **States**: lifecycle words: draft, submitted, approved, expired, archived.
- Split compound requirements ("create and share") into one `REQ-` per outcome; keep the original number as
  a prefix (`REQ-4a`, `REQ-4b`).
- Vague words ("fast", "easy", "secure") are not end-user checkable as written: ask for a number or an
  observable behaviour, or mark n/a with what would test it.

## Live site: start from the crawl

When the `crawl_app` tool is available, the server's **safe crawler** lists every interactive element a role can
reach (including those behind menus, tabs, dialogs, row menus, hover menus and pagination) without changing data:
every POST/PUT/PATCH/DELETE, GraphQL mutation and WebSocket message is blocked and recorded, and logout is never clicked.
GET links with side effects (approve or unsubscribe links, `?action=` URLs) are not blocked, and a crawl puts real load
on the site: crawl production only with the user's OK.

1. `crawl_app(projectId)` signed out, then `crawl_app(projectId, identityId)` for each role identity
   (`list_identities`). Pass `environmentId` when the start URL uses `{{VAR}}` values. One crawl per scope runs at a time.
2. Poll `get_crawl(crawlId)` until it finishes. `PARTIAL` means a limit stopped it: the screens it reached are
   still good; crawl again with higher `limits` only if a screen you need is missing.
3. Read `list_ui_elements(projectId, environmentId?, identityId?)` with the same `environmentId` and `identityId` you crawled with (each pair is its own inventory) (filters: `screen`, `kind`, `risk`, `q`; follow `nextCursor`).
   Each row gives screen, kind, role, name, risk (`read` / `write` / `destructive` / `external`), `revealLabel`
   (how to reach it, e.g. `SCR /orders → row 1 ⋮ → "Delete"`) and a selector.
4. Map rows to the model:
   - screens (route patterns) → `SCR-`; the `revealLabel` gives the nav path;
   - buttons, menu items and links → candidate `CAP-`s (a `write`/`destructive` row is a capability that changes data;
     its `blocked` request names the endpoint);
   - inputs on a form → fields and `RULE-` candidates (submit nothing; messages still come from `observe` or code);
   - the same element present for one identity and absent for another → a matrix cell (allowed / denied) only when
     both crawls are `COMPLETED` and reached that screen without a degraded `hint`; otherwise the cell is unknown:
     confirm it with `observe` or the user. A `PARTIAL`, `FAILED` or `CANCELLED` crawl never proves "denied".
5. Resources in `get_crawl` (e.g. `order` with its `creates`, `updates` and `deletes` requests and `hasDelete`) tell which data a check can clean up.
   `hasDelete: false` means a creating check would leave data behind: plan it as blocked until a write-enabled
   environment exists and the user agrees.
6. `hint` in `get_crawl`: some screens load their data by POST and look empty in safe mode. Show the user the
   endpoints; add them to `allowPosts` (named endpoints only) and crawl again **only with the user's OK**.

Source for these items: `crawl:<crawlId>` with the identity used. If the tool says the crawler is not enabled
(server) or is off for this app, use the manual exploration below; for the app case, tell the user that someone with
`plugin:manage` can turn it on in the app's Settings → MCP & plugin.

## On a live site (Observe)

Without the crawler (or to see what one element does), use the SIA MCP recorder as a black-box explorer; nothing is saved unless you call `save_test`.
1. `start_recording(projectId, url="{{BASE_URL}}", environmentId)`; sign in as each role with `{{VAR}}` values.
2. `observe()` on each page: the accessibility snapshot gives real link names (screens), buttons (capabilities),
   headings, form labels and required markers (rules), and badges (states).
3. Follow every navigation link once per role; note links that differ between roles (matrix evidence).
4. Submit an empty form once to collect validation messages. Don't submit anything that sends email, charges,
   or deletes real data.
5. `finish_recording()` without saving, or delete the scratch check.

Hand-offs: whatever one role creates that appears in another app's lists. Create it only with a writable test
account (`DATA-` says yes), then look for it in the other app as the other role.

Source for these items: `observed:<url>` with the role used.

## Reconciling

Match by meaning, not names: code calls it `Invoice`, the PRD says "bill". When code and requirement differ in
a detail (limit 10 vs 20), that is a Conflict, not a match. Before marking a Conflict, trace both ends (the UI
flag and the server check): requirement docs go stale, and a later note ("this is a bug") can contradict an
earlier spec the code follows. Then it is a stale requirement to fix in the doc, not a Conflict to test.

For every permission, record the UI gate and the server gate separately. A UI gate coarser than the server
("has any edit scope" vs `checks:edit`) is invisible with the default roles and shows up only for custom
roles: add such a role to the matrix. Prefer the observed site over code when they differ
(the deployed build is what users get) and note the difference: it can mean an undeployed change.
