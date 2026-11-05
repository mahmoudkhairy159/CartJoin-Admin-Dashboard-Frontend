# Track C — detail presentation redesign

## Coverage

All **44 detail pages** use the new presentation primitives. The per-page checklist is in
[detail-preservation-checklist.md](detail-preservation-checklist.md). No detail page was excluded.
The original tab identifiers, permission expressions, action handlers, related-list inputs,
and page loading/error/not-found bindings remain. Audit log and wallet case, previously without
detail tabs, now have an Overview tab. The role page retains its `details` tab ID and its existing
translated Overview label, preserving existing URLs.

Changes:

- The shared header has one `h1` with bidi-isolated title. Section headings use `h2`; nested
  headings use `h3`. Existing avatars, chips, labels, controls and action handlers remain.
- Every page has a three-fact summary strip and a responsive main/aside composition. Existing
  summary/audit/contact/access/lifecycle cards supply the aside; compact pages without such a
  card use the technical disclosure there. The layout stacks below 768px and flattens old
  nested Bootstrap columns so a narrowed main column does not contain squeezed third-width cards.
- The eight largest pages have feature-owned summary presentation children: returns, shipments,
  invoices, orders, shipping providers, payments, coupons and notifications. Orders also extract
  totals and tender into `order-money-details`. Amounts remain the original decimal strings.
- Summaries for the large screens use existing business facts: order grand total/unit count/
  refunded total, invoice total/status/due date, return number/status/received and requested
  quantities, shipment tracking/carrier/tenant, payment amount/provider/refunded amount,
  shipping-provider status/active tenants/issued labels, coupon value/usage/expiry, and
  notification channel/audience/sent date. The color record uses code/title/translation count.
- Added `detail-section`, `definition-list`, `summary-strip`, `money-summary`,
  `technical-details` and `copy-button`, each with a component spec. Info cards now reuse the
  semantic definition list. Shared source styles cover projected content, long values,
  logical spacing, figure alignment and mobile stacking.
- IDs are moved out of fact grids into collapsed, copyable technical disclosures. Audit batch
  UUID and wallet case reference are also moved with their labels and visibility conditions,
  with copy buttons. Webhook delivery's string ID already passes through the same copyable
  `recordId` input; no additional event identifier is invented.
- All existing JSON viewers sit inside collapsed technical disclosures, retaining their data,
  labels, existing tabs and lazy rendering. Order Overview also presents the existing lifecycle
  timeline in the aside while retaining its dedicated timeline tab.
- 187 plain date display expressions now use `app-relative-date`, preserving the source value
  and original empty fallback. Full absolute values are available through the shared accessible
  tooltip. Explicit split medium-date/short-time and date-only presentations remain intact.
- Product rating/gallery, category locale and shared locale badges now use semantic palette
  tokens; shipping-provider code uses the shared mono font token.

Header follow-up by the dialog agent migrates 32 multi-action headers to a prominent primary
and a secondary disclosure; 12 sole-back-action headers keep their single action. The disclosure
deliberately uses native buttons and a labelled group, not a fake ARIA menu: this preserves nested
status toggles, disabled states, permission directives and native keyboard activation. It supports
Tab, Escape with focus return, outside dismissal, RTL alignment and 44px targets.

## References and decisions

Read-only structural references: Tagus `products-order-details` (8/4 order composition and
lifecycle), `invoice-details` (amount rows), `mp-personal-info` (label/value cards), existing
entity media/locale port, and the application's existing detail/header/tab/info-card tests.
No backend contracts, models, services, guards, routes, enums or permission keys were changed.
No additional record fetch was introduced. Existing page states govern the single loaded record;
independent lazy related resources retain their own loading, empty, error and paging states.

The unattended approval override was applied to the pilot and rollout: existing values and
controls were preserved and the shared Tagus structure was selected without pausing.

## Verification

- `python review/check-detail-preservation.py`: **44 passed, 0 failed** after the final
  UUID/header/date/child migrations. The baseline enumerates original displayed expressions,
  events, states and tabs. The date ledger records each exact field and fallback mapping.
- Focused ESLint over all detail folders and the changed shared components: clean after fixes.
- `node node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js -p tsconfig.app.json --noEmit`:
  passed without diagnostics after the final migration.
- New specs cover semantic headings, projected definition rows, zero/null behavior, exact
  decimal strings, clipboard success/failure/disabled cases and collapsed copyable IDs.
  Updated webhook heading expectations from `h5` to `h2`. Header/relative-date specs are
  recorded in the dialog report.
- `npx ng test --watch=false --filter '*detail*'`: blocked by PowerShell execution policy.
  Retried as `npx.cmd ng test --watch=false --filter '*detail*'`: compilation blocked by
  esbuild ancestor-directory access denial, followed by unresolved absolute styles/specs and
  Angular packages. **No tests executed**, so the new assertions are not claimed as runtime-passing.
  Root runs the required complete gate commands separately.

## Limits

No browser, screenshots, desktop/mobile/tablet, EN/AR, light/dark, keyboard/touch or reduced-motion
visual checks were performed, per the unattended task override. Runtime component tests remain
unverified because the required test runner could not compile under the sandbox. The source
preservation check is evidence of retained expressions and handlers, not proof of equivalent
rendering. Large screens retain their feature-specific tables and forms in the parent where
extracting those would require moving business behavior; the new children are presentation-only.
