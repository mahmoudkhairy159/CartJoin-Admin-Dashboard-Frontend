# Prompt — Admin Dashboard UI/UX overhaul (detail screens, popups, theme, bug fixes)

> Paste everything below the line into a fresh Claude Code session opened in
> `CartJoin-Admin-Dashboard-Frontend/`.

---

## Role and goal

You are a senior Angular engineer and product designer. Overhaul the UI/UX of the CartJoin
Platform Admin dashboard in five tracks:

- **A. Bug and issue sweep**: fix broken, unreadable, or inconsistent UI across the app.
- **B. Readable links**: every entity link (currency, tenant, vendor, customer, and so on) must be
  legible and look like a link in every context.
- **C. Detail screens redesign**: same data, new structure, better hierarchy.
- **D. Popups/dialogs redesign**: one consistent, accessible dialog system.
- **E. New theme**: a new color palette and font pairing based on current best practices.

**Hard rule: same data, same behavior.** Every field, chip, table, tab, action, link, permission
check, and state shown today must still be there afterwards. You change _layout, hierarchy,
grouping, styling, and presentation_. You do not change services, models, API calls, routes,
guards, permission keys, generated enums, or the backend contract. If a field looks like noise,
de-emphasize it (collapse it, or move it to "Technical details"). Never delete it.

## Read first (mandatory, before any edit)

1. `CLAUDE.md` and `AGENTS.md`: project rules. They override this prompt **except where this
   prompt explicitly authorizes a deviation** (see "Authorized deviation" below).
2. `admin-dashboard-frontend-documentation/features/ui-ux-polish.md`: the existing UX/motion
   guide. Update it at the end.
3. `design-audit/DESIGN_SPEC.md`, `design-audit/DRIFT_REPORT.md`, `review/AUDIT.md`,
   `review/TASKS.md`: known problems. Treat every open item as an input to Track A.
4. Styling sources: `src/styles.scss`, `src/styles/_tokens.scss`, `_overlays.scss`,
   `_entity-detail.scss`, `_tables.scss`, `_ui-kit.scss`, `_rtl.scss`, `_motion.scss`.
5. Tagus (`/tagus/src/`) is the structural/markup reference. Closest screens:
   - `pages/ecommerce-page/products-order-details/`: orders and transactions
   - `invoice/invoice-details/`: invoices and financial documents
   - `pages/ecommerce-page/product-details/`: catalog entities
   - `contact-list/member-profile/` (`mp-overview`, `mp-personal-info`, `mp-activity-timeline`,
     `mp-stats`) and `pages/profile/`: people and accounts
   - `apps/to-do-list/task-details/`: tickets, cases, and moderation items
   - `ui-kit/` (dialogs, chips, tabs, buttons): popups and primitives
6. Shared components in `src/app/shared/components/`, especially `detail-page`, `detail-header`,
   `detail-tabs`, `info-card`, `stat-card`, `status-chip`, `status-timeline`, `entity-card`,
   `entity-link`, `entity-label`, `user-info`, `actor-reference`, `related-list`,
   `related-ids-table`, `json-viewer`, `content-viewer`, `data-table`, `empty-state`, `skeleton`,
   `confirm-dialog`, `type-to-confirm-dialog`, `import-dialog`. Read their code and specs
   before changing anything.

### Authorized deviation (owner-approved)

The project owner explicitly authorizes **replacing the color palette and font pairing**. Do it
**inside the existing token system** (`_tokens.scss`, the font variables in `styles.scss`, and the
Material theme config). Do not add a second token system, and keep Tagus layout and component
structure. Record this decision and its rationale in the UX guide.

## Research (do this before designing)

Use web search and fetch to gather **current (2025–2026) best practices**, and cite the sources
you used in your design proposal:

- Admin/data-dense dashboard design: information hierarchy, detail pages, definition lists,
  KPI tiles. Look at references such as Material 3, Carbon, Atlassian, Polaris, Linear, Stripe.
- Dialog/modal UX and accessibility: WAI-ARIA APG dialog pattern, focus trap and focus
  return, destructive confirmation patterns, and when to use a side sheet instead of a modal.
- Accessible color: WCAG 2.2 AA contrast (4.5:1 text, 3:1 UI and large text). Use APCA as a
  secondary check. Pick a palette that works in light and dark, with semantic status colors
  that do not rely on hue alone.
- Font pairing for a bilingual (English + Arabic) dashboard: a UI sans with tabular figures
  that reads well at 12–14px, paired with a matching Arabic face (for example IBM Plex Sans +
  IBM Plex Sans Arabic, Inter + Noto Sans Arabic, or Geist + Readex Pro). Self-host via
  `@fontsource`. No Google Fonts CDN.

Use `context7` for Angular Material 22 / CDK theming and dialog APIs.

## Track A: bug and issue sweep

Audit the whole app (shell, lists, forms, details, dialogs) and fix:

- Low-contrast or unreadable text, chips, links, placeholders, and disabled states, in light
  **and** dark mode.
- Overflow, clipping, and wrapping bugs: long names, emails, URLs, Arabic text, money, IDs.
- RTL bugs: mirrored icons, margins and paddings using left/right instead of logical
  properties, LTR-only values (codes, SKUs, emails) not isolated with `bdi dir="ltr"`.
- Raw enum values, ints, `null`, or `undefined` leaking into the UI; inconsistent empty-value
  placeholders.
- Missing or broken loading, empty, and error states; spinners with no label; double
  submissions.
- Console errors and warnings, broken routes and links, permission-gated buttons that render
  but do nothing.
- Inconsistent spacing, radii, shadows, and button hierarchy between screens.

Every bug fix gets a regression test (unit or component) where feasible. Keep a running list of
what you found and fixed.

## Track B: readable entity links (for example, currency)

Entity links (`app-entity-link`, `DataTableColumn.reference`, and destinations in
`shared/utils/entity-destinations.ts`) currently use a `main-color` class that becomes
unreadable on some surfaces, such as chips, tinted cards, table rows, and dark mode.
Currency is the reported example. Fix it at the source:

- One link token pair (`--appLinkColor` / `--appLinkHoverColor`) with ≥ 4.5:1 contrast on every
  surface it appears on, in both themes.
- Links are distinguishable without color alone: an underline on hover and focus at minimum.
  Consider a subtle resting underline in dense tables. Focus rings must be visible.
- Links inside chips, stat cards, and colored backgrounds inherit a readable variant.
- Long link labels truncate with an ellipsis and a tooltip, with bidi isolation preserved.
- Non-linked fallbacks (missing ID, no permission, unimplemented destination) render as plain
  readable text, not as a faded link.
- Check every entity type in `entity-destinations.ts` across lists, details, cards, and chips.

## Track C: detail screens redesign (44 screens)

Start with the largest screens. They show the problems most clearly: `returns` (665 lines),
`shipments` (592), `invoices` (541), `orders` (468), `shipping-providers` (463), `payments`
(421), `coupons` (390), and `notifications` (386).

Problems to fix: flat walls of label/value pairs; key facts not visible at a glance; tabs used
as dumping grounds; technical fields competing with business data; inconsistent section order
and empty values; monolithic templates.

**Shared skeleton** (adapt it per entity type, and keep `app-detail-tabs` with **Overview**
first, as `CLAUDE.md` requires):

1. **Header**: back/breadcrumb, icon or avatar, title, subtitle, status chips. The primary action
   is prominent; secondary actions go in an overflow menu.
2. **Summary strip**: 3–5 KPI tiles built only from fields that already exist (amount,
   statuses, counts, key dates).
3. **Main + aside** (about 8/4 columns on desktop, stacked on mobile). The main column holds
   grouped section cards with headings, `data-table` for collections, and right-aligned
   invoice-style money totals. The aside holds related entities (`entity-card` /
   `entity-link`), the lifecycle `status-timeline`, and audit info (`actor-reference`).
4. **Tabs**: Overview, then the lazy related-resource tabs that already exist. The Overview tab
   must stand on its own.
5. **Technical details**: collapsed by default. IDs and UUIDs with copy buttons, plus raw JSON
   (`json-viewer`).

Entity-type variants:

- **Transactional** (orders, payments, refunds, returns, shipments, invoices, commissions,
  wallet cases)
- **People/accounts** (admins, users, tenant-admins, vendor-admins, vendors, tenants,
  tenant-vendors, tenant-branches)
- **Catalog/content** (products, brands, categories, banners, CMS pages, content blocks,
  navigation menus, FAQs, SEO redirects, tags, colors). Put media or a preview first, and show
  en/ar translations side by side.
- **Config** (currencies, taxes, geo, price-lists, shipping-providers, roles, tenant-roles,
  vendor-roles, user-groups, webhooks, notifications, flash-sales, coupons, audit-logs,
  support-tickets, reviews). Use compact definition lists; show permissions as a read-only
  grouped matrix.

New shared components (with specs): `detail-section`, `field-row`/`definition-list`,
`summary-strip`, `money-summary`, `technical-details`, `copy-button`. Split oversized templates
into presentational children inside each feature folder.

## Track D: popups/dialogs redesign

Inventory every `MatDialog` usage and dialog component: `confirm-dialog`,
`type-to-confirm-dialog`, `import-dialog`, `coupon-delete-dialog`, `faq-reorder-dialog`,
settlement and payout dialogs, `commission-adjustment-form`, and dialogs opened from admin,
role, notification, product, loyalty, and profile screens. Then:

- Build **one dialog shell** (`app-dialog-shell`) with a header (icon, title, optional
  subtitle, close button), a scrollable body, and a sticky footer with right-aligned actions
  (mirrored in RTL). Offer sizes `sm` / `md` / `lg` / `fullscreen-on-mobile`, plus a tone
  (`default` / `danger` / `warning`).
- Use a consistent action order and wording: primary on the end side, cancel as a text or
  secondary button. Destructive actions use the danger tone and name the action ("Delete
  coupon", not "OK").
- Accessibility: `role="dialog"` / `alertdialog`, `aria-labelledby` / `aria-describedby`,
  initial focus on the first field (or on Cancel for destructive dialogs), focus trap, focus
  return, Esc to close, no close on backdrop click while there are unsaved changes.
- States: loading/submitting (buttons disabled, with a spinner and label), inline 422 field
  errors, and a server error banner inside the dialog.
- Read-only "details" dialogs (settlement and payout details) reuse the Track C
  `definition-list`. Evaluate turning long ones into a **side sheet/drawer**.
- Restyle the backdrop, elevation, radius, and enter/exit motion via `_overlays.scss` and
  `_motion.scss`. Respect `prefers-reduced-motion`.
- Migrate every existing dialog to the shell without changing its inputs, outputs, or result
  values.

## Track E: new theme (colors and font)

- Propose **2–3 palette options**. Each option has: a brand primary with a 50–950 tonal scale,
  a neutral scale, semantic status colors (success, warning, danger, info, progress), surface,
  border, and text roles, and a link color. Each is defined for light and dark mode and
  verified against WCAG AA, with a contrast table in the proposal.
- Propose **2 font pairings** (Latin + Arabic, with tabular numerals and a mono face for IDs),
  with a type scale (sizes, line-heights, weights).
- After I pick one, implement it by **re-pointing the existing tokens** in `_tokens.scss`,
  `styles.scss` (`--appFontSans`, `--fontFamily`, `--headingFontFamily`, `--appFontMono`), and the
  Material theme config. Swap the `@fontsource` packages (`npm install`, then remove unused font
  packages). Remove hard-coded hex values found outside the token file.
- Re-check status chips, charts (ApexCharts colors), sidebar, header, tables, forms, and
  dialogs in both themes and in RTL.

## UX requirements (all tracks)

- Formatted values: money as a string through the existing pipes (never `parseFloat`); dates
  shown relative with the absolute value on hover; enums through the generated label maps and
  `status-chip` variants.
- `dir="auto"` / `bdi` for mixed text; LTR for codes, SKUs, IDs, emails, and URLs.
- Every section has its own skeleton, empty, and error state.
- Responsive: 1 column below 768px; tables scroll or become card lists on mobile.
- Accessibility: one `h1`, sections as `h2`, landmarks, logical focus order, visible focus,
  `aria-label` on icon buttons, 44px touch targets, `prefers-reduced-motion`.
- All new copy uses ngx-translate keys in **both `en` and `ar`**. No hard-coded strings.

## Engineering constraints

- Angular 22: standalone components, `OnPush`, zoneless, signals (`input()`, `computed()`), and
  `@if` / `@for` / `@switch`. Match the existing code style.
- `.ts` changes in feature components are limited to view-model `computed()` helpers and
  wiring to the new shared components.
- No Tailwind, no React or Framer Motion, no Google Fonts CDN, no new UI library.
- Package manager: **npm** (the project config overrides the global Bun preference). Tests:
  `ng test` (Vitest); single file: `ng test --filter <pattern>`. Lint: `npm run lint`.
- **Do not run `ng serve` / `ng build` unless I ask.** When you need visual verification, ask me
  to start the dev server, then use the browser tools for screenshots.

## Execution plan

1. **Audit** (parallel subagents): (a) inventory every detail screen's fields, actions, tabs, and
   states as a "nothing lost" checklist; (b) inventory all dialogs; (c) Track A bug sweep plus
   the Track B link audit; (d) a theme audit listing hard-coded colors and fonts.
2. **Research** best practices (see above) and summarize the findings, with sources.
3. **Propose**: palette and font options with contrast tables; dialog shell anatomy; ASCII
   wireframes for one detail screen per entity type; a bug list with severity.
   **Stop and wait for my approval and theme choice.**
4. **Foundation**: tokens, fonts, link fix, dialog shell, and the new shared detail components,
   each with specs.
5. **Pilot**: `order-detail`, `admin-detail`, `confirm-dialog`, and one settlement dialog,
   end-to-end. Before/after screenshots go in `review/before` and `review/after` (en and ar,
   light and dark, desktop and mobile). **Wait for approval.**
6. **Roll out** in batches by entity type, with parallel subagents (one screen or dialog per
   agent, no two agents touching the same files). Each agent ticks off its inventory checklist.
7. **Fix the remaining Track A bugs.**
8. **Verify**: `npm run lint` and `ng test` green; update affected specs and Playwright
   selectors; diff every checklist to prove no data was dropped; run the `code-reviewer` agent
   and `/code-review`; update `ui-ux-polish.md` with decisions, references, and remaining
   limitations. Report any visual checks you could not perform.

## Out of scope

Backend behavior, API services, models, routes, guards, generated enums and permission keys, and
the read-only `tagus/` and `Laravel-Multitenancy-Ecommerce-Single-DB/` folders.

## Definition of done

- All 44 detail screens follow the shared skeleton; the checklists show 100% of the original data,
  actions, and states.
- All dialogs use the shared shell and meet the accessibility requirements.
- Entity links are readable (≥ 4.5:1) on every surface, in both themes.
- The new palette and fonts are applied through tokens only; no stray hex values or fonts remain.
- The Track A bug list is resolved or explicitly deferred with reasons.
- Verified in en/ar, light/dark, and desktop/tablet/mobile. Lint and tests pass. The UX guide is
  updated.
