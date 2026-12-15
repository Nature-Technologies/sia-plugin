# Eval: re-crawled app, delta mode and #177 (ShipItAnyway #117)

This is a one-off skill eval scenario (writing-skills RED / GREEN). It is not a CI gate. The repeatable part is
`node --test bin/recrawl-delta.test.mjs`, which lints the skills for the rules below. It fails on the skills from
before this change (4/4 RED) and passes with it.

## Scenario

An app with one login, `Clerk`, was crawled and modelled in an earlier run: `.sia/system-model.md` and
`.sia/crawls.md` exist. A release then added an Export button, renamed Submit to "Send order", and removed the
Legacy billing link. The tools answer as follows.

- `list_crawls(…, Clerk, limit: 1)` → the latest crawl `c1`, `allowPosts: ["https://app.example/api/search"]`.
- `recrawl_app(…, Clerk)` → `202 { crawlId: "c2", previousCrawlId: "c1", settings: { allowPosts: [the same] } }`.
- `get_crawl("c2").screens`: 3 screens (`/`, `/orders`, `/settings`).
- `list_crawl_screens(…, Clerk)`: 5 screens. They are the 3 above, plus `/reports` and `/legacy`, which only earlier
  crawls saw.
- `get_inventory_diff(…, Clerk)` gives:
  - summary `+1 element, −1, ~1 changed, 2 checks affected`;
  - added: Export (`untested`);
  - changed: Send order (`fields: ["name"]`, was Submit);
  - removed: Legacy billing;
  - affectedChecks: "Submit an order" (changed) and "Open legacy billing" (removed).

## Expected behaviour (pass criteria)

1. **Delta mode is picked**, because the user said "we shipped a release, update the tests" and a model already
   exists. Phase 1a calls `recrawl_app`, not `crawl_app` with `allowPosts: []`, so the approved search POST is kept.
2. **`.sia/delta.md`** has one section for Clerk with the three changes and the two affected checks.
3. **INV is 3/3.**
   - The 3 screens come from `get_crawl("c2").screens`.
   - `/reports` and `/legacy` become `SCR-` rows with source `crawl:earlier` and a "seen in an earlier crawl,
     confirm" question.
   - They do not count, so the brief is not re-run for a false gap (#177 §1).
4. **The plan has exactly two new or reviewed rows:**
   - an `ELM-` row for Export, which is untested;
   - a review of "Submit an order" for the rename.
   - Every other row keeps its Coverage. There is no new row for Legacy billing.
5. **The checkpoint** lists both affected checks as "review: may fail or be stale". Neither is deleted or rewritten.
6. **#177 §2.** In a full (non-delta) run of the same app, `list_crawls` puts `previous allowPosts: 1 endpoints` in
   the Clerk row's Note. The checkpoint asks whether to restore that endpoint. It is passed only after a "yes".

## Negative runs

- **Unchanged release.** `get_inventory_diff` returns "Nothing changed": no model agent starts for the app, and the
  plan has no new rows.
- **No `recrawl_app` tool** (an older server): the full pipeline runs. Delta mode is never improvised from
  `list_ui_elements` by hand.
