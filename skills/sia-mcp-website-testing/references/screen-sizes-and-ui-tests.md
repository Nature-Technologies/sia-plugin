# Screen sizes and UI tests (layout rules and pictures)

Part of the skill sia-mcp-website-testing: screen sizes for any check, then UI tests. Its rules (never make things up, drafts, cleanup) apply here too.

## Screen sizes

A check runs at one size: its `device`, or the default browser. To also cover other sizes, set
`extraViewports` on `create_test` / `update_test` (up to 9; `null` clears). Each entry is a device preset name or
a custom `{name, width, height, isMobile?, hasTouch?, deviceScaleFactor?}`. Names must differ from the base device
and from each other; `Default` is reserved.

- Use extras only where the layout changes what the user does: a hamburger menu on mobile, a table that
  collapses into cards, a touch-only control. Don't add sizes for pages that just reflow.
- The base run stays the normal run. Each extra adds one run per data case, one after another in one batch.
  Over 100 runs per check per trigger the trigger is refused (a suite skips that check and says why).
- Every size runs the same steps. Extras fit steps that work at every size (a responsive page whose controls
  stay the same). Where the steps differ, write one check per layout with its own `device` (a preset name; custom sizes exist only as extras): the menu is visible on
  desktop; on mobile the hamburger is visible and opens it. Never loosen a selector so it matches both.
- `create_test` preflight runs at the base and every extra. In block mode it refuses and names the failing screen
  size. When several runs start it returns `runIds`, base first.
- `trigger_run(viewport=...)` runs one check at only that size, one run per enabled data case (not saved, not with a suite). `start_recording`
  also takes `viewport` to explore at that size.
- Manual and hybrid checks: each screen size is its own to-do. Saved logins are captured at the base and shared
  by all sizes.

## UI tests

A UI test (`engine: 'UI'`) checks how screens look, not what they do. At each screen size (by default the app's:
Desktop, Tablet (iPad Pro 11) and Phone (iPhone 15)) it opens each `screen` step, checks it against the app's
layout rules, and takes a picture to compare with the last good one. Browser checks prove behaviour; a UI test
proves the page still fits, nothing overlaps, nothing is cut off, and tap targets are big enough.

- **What to cover.** The key screens and components: the home page, sign-in, the main list and detail pages,
  checkout or the main form, navigation. Take them from the crawl: `list_crawl_screens(projectId, environmentId?,
  identityId?)` returns ready-made `screen` steps; pass the ones you pick to `create_test(..., engine: 'UI')`.
  You do not need every screen. Screens crawled under another login go in a UI test for that login (`identityId`).
- **Setup steps only reach a state.** A UI test holds `screen` steps plus `goto`, `click`, `fill`, `press`,
  `keyboardPress`, `selectOption`, `upload`, `waitForSelector`, `waitForURL` to get there (open a menu, fill a form
  to its error state). No assertions: "Assertions belong in a Browser test". Each screen's `title` is its name in
  the results (unique, ≤ 80 characters); renaming it starts a new picture history.
- **Screen options** (`screen: {...}` on the step): `component` (a selector: check and picture only that element),
  `fullPage`, `masks` (selectors hidden in the picture), `ignoreAreas` (rectangles left out of the comparison),
  `freezeTime` (fixed clock and seeded random), `rules` (extra rules for this screen). Mask only content that
  changes on every run (clock, ads, random avatars, live counters), never something to hide a difference.
- **Screen sizes.** `screenSizes: 'APP'` (default) follows the app; `'OWN'` uses the test's `extraViewports`.
- **Built-in checks.** 14 run on every screen without any rule text (page fits the width, content on screen, no
  overlap, nothing covers a button or link, no cut-off text, images load and are not stretched, no 0 px controls,
  mobile viewport set, focused field not under a sticky bar, tap targets ≥ 24 px, plus warnings for 44 px targets,
  spacing, text under 12 px and tall sticky bars). `get_layout_rules` lists them with their ids and settings.
- **Known issues.** The first time a screen is checked at a size (and data case), what it finds is recorded as
  known and passes. Later runs fail only on new problems. A known problem that goes away is marked fixed; if it
  comes back it is new.
- **Pictures are evidence, not verdicts.** A changed picture never fails a run; it shows what moved. Only a
  `must-stay` rule turns a move into a failure.
- **Create.** `create_test` saves a quarantined `[DRAFT]` and starts its first run, as for any check. It skips the
  selector preflight: try the rules with `test_layout_rules` instead. The first run records what it finds as known,
  so read that run (`get_run` → `layout`) and report the real problems it found instead of hiding them.

## Writing rules

Rules are app-wide text in a CSS-like language (`.layout.css`). A test can add its own in `layoutOverrides`,
and a screen in `screen.rules`. Write a rule only for something the user or the design says must hold:

```
@screen phone { "Checkout button reachable" .checkout-button { visible: yes; min-size: 44px 44px; inside: screen; } }
@on "Checkout" { .order-summary { below: .cart-items; gap: >= 16px; } }
@screen desktop { header nav { must-stay: 4px; } }
@builtin readable-text { min-px: 14px; }
```

Sizes are `desktop`, `tablet`, `phone` (`mobile`), `all` or a size name; `@on` names screens (`"Account *"`).
Properties include `visible`, `width`, `height`, `min-size`, `inside`, `overlap: none`, `left-of` / `right-of` /
`above` / `below` (+ `gap`), `align`, `font-size`, `max-lines`, `text-clipped: no`, `count`, `must-stay` (moves at
most N px from the last good picture) and `css(<property>)`. Add `!warn` to a declaration to report without failing.

1. `get_layout_rules(projectId)`: read the current `source`, its `version` and the built-ins. Edit that text; the
   save replaces the whole text.
2. `test_layout_rules(projectId, testId, source, sizes?)`: **always**, before every save. It tries the draft on the
   test's screens without saving anything (no run, no pictures, no alerts) and lists each problem as NEW (would
   fail) or KNOWN. Line errors come back as "Line N, column M: …". While recording, `recording: true` checks the
   open page at once; try the whole test before saving. If the wait runs out, poll `get_layout_preview(previewId)`.
3. Fix the draft until it finds only real problems. A new rule that fails on today's page has found a real
   problem: report it, don't weaken the rule to make it quiet.
4. `set_layout_rules(projectId, source, note, baseVersion)`, with `baseVersion` = the `version` you read. Results:
   `applied: true` (new version); `applied: false` with `proposal` and `loosenings`; `errors` (nothing saved); or a
   conflict (someone saved first: read again, redo your change on the new text, try it, save).

**Never loosen a check to make a run pass.** Fix the page, or tell the user. A save that checks less (switches a
rule off, fail → warn, widens a limit, removes a selector, ignores more elements, `recordCurrentAsKnown`) is not
applied: the server turns it into a proposal a person accepts or declines in the app (UI tests settings, Agent
proposals). The same holds for a UI test edit that checks less (a new mask, ignore area or component, a screen or
screen size removed, looser overrides): `update_test` returns `applied: false, proposal, loosenings`. Propose a
loosening only when the user agrees the check is wrong; say why in `note`, then tell the user what the proposal
loosens (quote `loosenings`) and that it waits for them. Never try to get around a proposal.

Saving rules needs `layouts:edit` on the token (the SIA plugin preset has it). Without it `set_layout_rules` is not
in your tool list: say so, give the user the draft and the `test_layout_rules` result, and carry on.
`test_layout_rules` also needs `runs:trigger`.
