# Tracks A and B ? static audit and fixes (2026-11-05)

## Scope and evidence

Reviewed the requested redesign specification, repository rules/master-plan architecture, existing UX guide, `design-audit/DESIGN_SPEC.md`, `design-audit/DRIFT_REPORT.md`, `review/AUDIT.md`, and `review/TASKS.md`. Structural references: Tagus `pages/ecommerce-page/products-customers` HTML/SCSS and `tables/data-table/dt-tasks` SCSS; existing `data-table`, `entity-link`, `entity-label`, `user-info`, `actor-reference`, `status-chip`, `loading-block`, `empty-state`, and entity-picker ports/specs. A static search of shell/shared components found no `transition: all`, console logging, or placeholder `href="#"` controls. Existing permission and navigation mappings were preserved.

## Found and fixed

| ID   | Severity | Finding                                                                                                                           | Fix / regression evidence                                                                                                                                                                                                                                                                                |
| ---- | -------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AB1  | High     | Entity links relied on generic `main-color`; links could disappear into text or lose contrast on tinted surfaces.                 | Dedicated `--appLinkColor` / `--appLinkHoverColor`, resting underline, thicker hover/focus underline, visible focus ring. Source fix covers every destination and both data-table layouts. Entity-link specs assert dedicated class and preserved anchors. Palette/contrast validation owned by Track E. |
| AB2  | Medium   | Muted secondary IDs remained muted even when the name was a colored link; permission-denied fallbacks could resemble faded links. | Linked IDs inherit link color; plain fallbacks use readable text color and retain all content. Existing missing-ID/permission tests plus all-destination coverage.                                                                                                                                       |
| AB3  | Medium   | Long entity labels could expand dense cells; no full-label tooltip.                                                               | Bounded ellipsis, Material tooltip showing the complete rendered label including ID, bidi isolation. Tests cover long bilingual bound labels, projected labels, and label updates.                                                                                                                       |
| AB4  | Medium   | Data rows staggered on first load, delaying presentation of data and conflicting with stable-row motion requirement.              | Removed row stagger, timer, and per-row animation markup; route entrance remains. Regression checks initial load and subsequent pages remain unanimated.                                                                                                                                                 |
| AB5  | Medium   | Projected table headings were wrapped in an `h5`, producing nested headings.                                                      | Neutral header wrapper retains caller's heading. Regression checks no nested headings; title/actions unchanged.                                                                                                                                                                                          |
| AB6  | Medium   | Shared user name/subtitle and plain table values lacked bidi isolation.                                                           | `bdi dir="auto"` preserves bilingual names and emails without forcing surrounding paragraph direction. Component test checks content and isolation.                                                                                                                                                      |
| AB7  | Medium   | Mobile table labels/values were inline, and long values could overflow their card.                                                | Block label/value layout, `min-width: 0`, `overflow-wrap: anywhere`, normal whitespace. User-info title can shrink/wrap. Static CSS review only; visual verification not performed.                                                                                                                      |
| AB8  | Medium   | Shared overflow menu triggers were 30px targets.                                                                                  | Increased to 44px while retaining Tagus treatment. Static CSS review; touch-device verification not performed.                                                                                                                                                                                           |
| AB9  | Medium   | Entity-picker loading spinner had no accessible name.                                                                             | Existing EN/AR `loading.skeleton` translation names spinner; input already announces busy. Pending-source regression test.                                                                                                                                                                               |
| AB10 | Low      | Known flash-sale form test emitted an unhandled Angular router rejection after successful save.                                   | Stub and assert Router.navigate in the component test; production behavior untouched.                                                                                                                                                                                                                    |

## Existing audit inputs: disposition

- C1 / task 13: leaked historical Google Maps key needs owner rotation/referrer restrictions in GCP. Deferred: external account action, outside scope and unavailable unattended; no secrets inspected.
- H2 / task 7: raw color literals handled by Track E; this audit does not independently claim contrast of rendered pages.
- H3 / task 5: test-fixture duplication and production twins remain broader maintainability debt; detail presentation is addressed by Track C. Deferred general fixture refactoring because it is unrelated to visible defects and risks unnecessary churn.
- M2 / task 8: deliberate Material `::ng-deep` and `!important` overrides retained where required for Tagus component specificity. Removing them blindly would regress appearance.
- M4 / task 14: runtime axe/accessibility route runs deferred under explicit no-running-app override. Static component tests cover relevant semantics but are not a substitute.
- M6: coverage thresholds deferred; selecting a project-wide coverage policy is not part of this presentation change.
- M7: orphan build chunk pruning deferred; no user-facing fetch cost and build commands prohibited.
- task 3: optional madge/TS peer issue deferred; no madge dependency added and no install needed for this work.
- tasks 11?12: scratch/history artifact cleanup deferred; not UI work, and `.git` is explicitly off limits.
- L5 / task 16: fixed in AB10.
- Previously resolved audit items were treated as context, not reopened or reverted.

## Entity coverage and preserved behavior

The parameterized entity-link test iterates every key of `ENTITY_DESTINATIONS`, checks its existing href with a valid model ID, then checks denied permission renders readable text without an anchor. This covers currency, geographic, identity, commerce, content and all other registered destinations without duplicating or editing the central mapping. Existing actor-reference tests cover known/unknown polymorphic types. Existing table tests cover exactly one anchor per reference cell, both desktop and mobile, null IDs, named references and projected content. No routes, permissions, services, models, API calls, or generated constants changed.

Tooltip labels use rendered text after Angular completes the view so translated/projected labels remain accurate without change-detection errors. No added UI copy was necessary: the spinner uses an existing bilingual key. Reusable example:

```html
<app-entity-link type="currency" [id]="currency.id" [name]="currency.code ?? null" />
```

## Checks

Focused command and final result are recorded below after execution. Visual checks, screenshots, live console errors, touch behavior, browser keyboard navigation, and responsive/light/dark/RTL rendering were **not performed** under the unattended override. Unknown server enum values and app-wide runtime states cannot be conclusively audited without live data; existing maps/state branches remain intact.

- `npx.cmd eslint src/app/shared/components/entity-link src/app/shared/components/entity-label src/app/shared/components/user-info src/app/shared/components/data-table src/app/shared/components/entity-select src/app/features/flash-sales/pages/flash-sale-form/flash-sale-form.component.spec.ts`: **pass**, exit 0, no lint errors.
- `npx.cmd ng test --watch=false --include='**/entity-link.component.spec.ts' --include='**/entity-label.component.spec.ts' --include='**/user-info.component.spec.ts' --include='**/actor-reference.component.spec.ts' --include='**/data-table.component.spec.ts' --include='**/entity-select.component.spec.ts' --include='**/flash-sale-form.component.spec.ts'`: **blocked**, exit 1 before tests. Angular/esbuild could not read ancestor directory `../../../../../..` (`Access is denied`), then failed to resolve existing source files, `@angular/core`, and styles. **0 tests executed**; this is not a passing test result.

Filled-primary surfaces can opt into `surface="primary"` on `app-entity-link`; foreground, hover, focus, and non-linked fallback then use `--appOnPrimaryColor`. Existing links were found on neutral/soft-tinted surfaces, not filled primary surfaces. This explicit contract avoids guessing contrast from an arbitrary ancestor background. Regression coverage verifies the opt-in and denied fallback.
`npx.cmd ngc --noEmit -p tsconfig.spec.json`: **pass**, exit 0; Angular template and TypeScript checks at the current shared-workspace snapshot. This does not replace the blocked Vitest execution.
