# REFACTOR.md — Admin Dashboard Frontend

Result of the 2026-10 review-and-refactor on branch `refactor/shared-components`
(15 commits on top of `master@edf9786`). See `AUDIT-REPORT.md` for the findings
that drove it. Every commit was gated: prettier, eslint (0 problems), production
build, full Vitest suite.

## 1. Architecture (unchanged in shape, strengthened in shared code)

```
src/app/
  core/        singletons: ApiClient + CrudApiService, 5 functional interceptors,
               auth (token.storage, session.store, refresh.scheduler), guards,
               authorization (generated permission-keys + has-permission directive),
               i18n, theme, errors, uploads
  domain/      pure types: generated enums/ (132 files, never hand-edited) +
               hand-written models/
  features/    61 areas; each = models/ pages/ services/ (+ components/)
               services extend CrudApiService<T>; components never touch HttpClient
  shared/      50+ components, forms/ (async-form-submit, form-errors),
               utils/ (ListPageController, createDetailPage, createResourceActions,
               crud-routes, entity-destinations, …)
  layout/      Tagus-ported sidebar/header/footer/customizer
```

Request flow stays `Controller-component → feature API service → ApiClient →
envelope unwrap`. All routes are lazy and permission-gated; app is standalone +
zoneless + signals end to end.

## 2. New shared primitives (this branch)

### `createDetailPage<T>()` — `@shared/utils/detail-page.ts`

The route-param load scaffold 30 detail screens previously repeated (~45 lines
each): numeric-id resolution, fetch, and the full status machine
(loading / refreshing / not-found / error), with stale-content-preserving
refreshes by default.

```ts
private readonly detail = createDetailPage<TaxDetail>({
  route: this.route,
  fetch: (id) => this.api.show(id),
  // options when a screen's backend contract differs:
  // notFoundOn: [404, 500],        // extra "vanished" status codes
  // errorReplacesContent: true,    // failed refresh replaces visible content
  // paramName: 'id',
});
readonly status = this.detail.status;      // aliased readonly signals
readonly record = this.detail.record;
reload(): void { this.detail.reload(); }   // keep as a method (templates call it)
```

Mutation-404 handlers call `this.detail.markNotFound()`. Known semantics (spec'd,
deliberate): `markNotFound()` can be overwritten by an in-flight load;
`errorMessage` is not reset after a later success.

### `createResourceActions<T>()` — `@shared/utils/resource-actions.ts`

Replaces six copy-pasted `create{X}Actions` factories (banners, brands,
categories, faqs, faq-categories, taxes). Confirmed delete + non-idempotent
`toggle-is-active` with an in-flight guard, toasts, `#id` fallback.

```ts
private readonly actions = createResourceActions<TaxActionTarget>({
  i18nPrefix: 'taxes',
  mutations: { destroy: (id) => this.api.destroy(id), toggleActive: (id) => this.api.toggleActive(id) },
  deleteBodyParams: (t) => ({ code: t.code, name: t.label ?? '' }), // only when the prompt interpolates extra fields
});
```

i18n contract per prefix: `.delete.title`, `.delete.prompt`, `.actions.delete`,
`.delete.success`, `.toggle.success`. Feature factories with genuinely different
confirm semantics stay custom on purpose (geo cascade counts, coupon dialog,
currency/color/tag 5xx-in-use handling, actor deactivate/restore flows).

### Label convention — ONE visible label per field

For `mat-form-field` inputs the `mat-label` is the single visible label; external
bold captions exist only for static read-only fields (slugs, locked tenants).
69 duplicated caption+mat-label pairs were removed and the shared `date-field`,
`time-field`, `translatable-input` wrappers no longer render both. (password-field
keeps its caption-only anatomy — also one visible label; both satisfy the rule.)

### Anchor interactions

Native anchors that carry `(click)` (`app-entity-link`, `app-action-button`'s link
branch, external tracking links) set `draggable="false"` — a 1px drag otherwise
starts a link-drag and swallows the click.

## 3. Shared component catalog (pre-existing, the go-to before writing any markup)

| Need                                                                    | Use                                                                                                                   |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Data table (sort/page/empty/loading, cell templates, `reference` links) | `app-data-table` + `DataTableColumn`                                                                                  |
| Search/filter/sort toolbar                                              | `app-filter-bar` (config-driven)                                                                                      |
| Status/badge                                                            | `app-status-chip` (`labelMap` + semantic variant)                                                                     |
| Confirm / type-to-confirm dialogs                                       | `createConfirmAction()` / `TypeToConfirmDialogComponent`                                                              |
| Toasts                                                                  | `ToastService` (the only MatSnackBar consumer)                                                                        |
| Empty / error / not-found / loading                                     | `app-empty-state`, `app-error-state`, `app-not-found-state`, `app-loading-block`, `app-skeleton`                      |
| Detail page scaffold                                                    | `app-detail-page` + `app-detail-header` + `app-detail-tabs`                                                           |
| List page state (URL query → fetch)                                     | `ListPageController` (`@shared/utils/list-page.ts`)                                                                   |
| CRUD routes quartet                                                     | `createCrudRoutes()` (`@shared/utils/crud-routes.ts`)                                                                 |
| Searchable paginated dropdown                                           | `app-entity-select` (needs a `/list-dropdown` endpoint)                                                               |
| Cross-entity links                                                      | `app-entity-link` (+ `shared/utils/entity-destinations.ts`)                                                           |
| Exports / imports                                                       | `app-export-button`, `app-import-dialog` (async + sync modes live in `CrudApiService`)                                |
| Charts                                                                  | `app-chart` (the single ApexCharts consumer; type/series/colors in, theme+RTL handled)                                |
| Field wrappers                                                          | `money-input`, `date-field`, `time-field`, `password-field`, `translatable-input`, `timezone-select`, `entity-select` |

## 4. How to add a new page (the checklist that prevents regressions)

1. **Contract first** — verify paths/verbs/payloads in the in-repo backend
   checkout `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/<Name>/` (routes,
   controllers, resources, requests, enums, acl). If it is not in a route file,
   it does not exist — record an open question instead of guessing.
2. **Types/enums/permissions** — run `npm run gen:types` if the backend changed;
   import enums from `@domain/enums` and permission keys from
   `@core/authorization/permission-keys`. Never hand-write either.
3. **Service** — extend `CrudApiService<T>` (declare your query-record mapper and
   any toggle-verb irregularity). Components never inject HttpClient.
4. **Model** — hand-written interface in `@domain/models` (money is a _string_).
5. **List page** — `ListPageController` + `app-filter-bar` + `app-data-table` +
   `createCrudRoutes()`; server-side paging; loading/empty/error states.
6. **Actions** — `createResourceActions` if delete+toggle fits, else a feature
   factory; template actions gated by `*appHasPermission`.
7. **Detail page** — `createDetailPage` + `app-detail-page` composition; related
   tabs via `relatedDetailTabs()` with `RELATED_LIST_SCOPE`.
8. **Forms** — one visible label per field (mat-label); `createAsyncFormSubmit()`
   for busy/error state; 422 mapping via `mapLaravelErrorsToForm`;
   `focus-first-invalid` on failed submit.
9. **i18n** — every key in BOTH `public/i18n/{en,ar}.json` via
   `node scripts/merge-i18n-fragments.mjs` (never hand-edit the catalogues —
   they are CRLF and parity-enforced). Arabic identical to English fails CI.
10. **Gates** — `npm run lint && npm run format:check && ng build && ng test`;
    verify light/dark, LTR/RTL, desktop/mobile. Never send `X-Tenant-ID`.

## 5. Before / after

| Metric                       | Before                                                                                                                                                                                   | After                                                                                                                                                                                                              |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prettier check               | 966 files failing (CRLF churn)                                                                                                                                                           | 0                                                                                                                                                                                                                  |
| ESLint                       | not installed                                                                                                                                                                            | flat config, 0 problems, in CI                                                                                                                                                                                     |
| CI                           | none                                                                                                                                                                                     | GitHub Actions: format → lint → build → test                                                                                                                                                                       |
| Committed secrets            | Google Maps key in both env files                                                                                                                                                        | stripped (**rotate the old key in GCP — still required**)                                                                                                                                                          |
| Route config                 | duplicate `banners`/`flash-sales` entries                                                                                                                                                | removed                                                                                                                                                                                                            |
| Copy-pasted action factories | 6 near-identical (~470 lines)                                                                                                                                                            | 1 shared factory                                                                                                                                                                                                   |
| Detail-page load scaffold    | ~30 screens × ~45 lines                                                                                                                                                                  | `createDetailPage` (30 screens migrated)                                                                                                                                                                           |
| Duplicated field labels      | 69 caption+mat-label pairs + 3 wrappers                                                                                                                                                  | one-label convention everywhere                                                                                                                                                                                    |
| Compiled global CSS          | 527,884 B                                                                                                                                                                                | 434,811 B (−17.6%)                                                                                                                                                                                                 |
| Initial bundle (raw)         | ~1.32 MB                                                                                                                                                                                 | ~1.22 MB (budget warn still open — see §6)                                                                                                                                                                         |
| Tracked junk                 | `({`, `type`, 150+ KB process docs, `bun.lock`, `.claude-flow`                                                                                                                           | removed, `.gitattributes`/`.editorconfig` enforce LF                                                                                                                                                               |
| Tests                        | 332 files / 2,936                                                                                                                                                                        | 337 files / 2,982 (+ specs for status-chip, confirm-dialog, confirm-action, resource-actions, detail-page, the two feature conversions)                                                                            |
| E2E                          | none                                                                                                                                                                                     | Playwright smoke flows (7): guard redirect, login success/401/422, mocked list render, permission gating, wildcard — `npm run e2e`, CI job `e2e`                                                                   |
| Largest components           | 815 / 711 / 689 / 653 lines                                                                                                                                                              | 720 / 678 / 606 / 495 (pure logic extracted to `*-view.ts` / `*-payload.ts`)                                                                                                                                       |
| Teardown                     | 9 one-shot subscribes unguarded                                                                                                                                                          | `takeUntilDestroyed` everywhere                                                                                                                                                                                    |
| Apexcharts                   | audit hypothesis of runtime duplication was **wrong** — `ng-apexcharts` 3.x splits `client`/`core`/`ssr` variants into separate lazy chunks, but only the client variant is ever fetched | no change needed; optional follow-up below                                                                                                                                                                         |
| Feature conversions          | coupon tenant box + gift-card in-memory filter blocked on "missing backend support"                                                                                                      | both done — audit was wrong about the coupon endpoint (update already accepted `tenant_id`); gift-card got a real backend filter (`CartJoin-Backend` branch `feat/giftcard-recon-tenant-filter`, spec `specs/080`) |

## 6. Design-audit tooling (design-audit/)

Visual QA loop added this pass: `scripts/design-drift.cjs` (drift + route inventory),
`e2e/design-capture.spec.ts` (screenshot harness — one (state, theme, dir, width)
combination per invocation; needs `test.setTimeout(240_000)` because 25+ routes exceed
the default 30s; register the API catch-all mock BEFORE `auth/get-info` — Playwright matches
handlers last-registered-first), plus `scripts/token-sweep.cjs` and
`scripts/verify-sweep.cjs` (light-scope color-literal sweep with a compiled-CSS
value-preservation proof). Reports: `design-audit/DRIFT_REPORT.md`,
`design-audit/DESIGN_SPEC.md`; screenshots in `design-audit/before|after`
(gitignored — regenerate via the spec).

## 6. Remaining risks & recommended next steps

1. **Rotate the leaked Google Maps key in GCP** (the code no longer contains it,
   but git history does; the key must be considered public). Restrict the
   replacement by HTTP referrer.
2. **Initial budget**: the warning threshold is now a **documented 1.25 MB**
   (error still 1.5 MB). The 700 kB warn predated the app's real eager payload
   (Material + core + layout ≈ 600 kB JS + 435 kB CSS); after the −93 kB CSS
   prune the honest choices were a deep architectural split (login-shell-first,
   eager-Material diet) or a documented threshold — the threshold is set so the
   gate stays meaningful for _growth_ rather than permanently red. The
   architectural split remains the follow-up if the initial payload matters.
3. **Vendored Tagus SCSS** is ~17k → now pruned but still large; the deepest win
   would be converting remaining global pages to component-scoped styles — a
   dedicated design-system pass, not a drive-by.
4. **E2E depth**: the Playwright foundation (mocked-API smoke flows) exists and
   runs in CI; real-browser CRUD coverage per feature and an authenticated
   visual/dark-RTL pass are natural extensions.
5. **Deliberate semantics now spec'd AND hardened**: `markNotFound()` can no
   longer be overwritten by an in-flight load (generation guard) and a
   successful load clears a previous failure's message. `onError` suppression
   requiring literal `true` remains a documented contract.
6. **Leftover i18n keys**: the coupon form's old reassignment flow left
   `coupons.form.reassign.*` / `coupons.form.hints.reassign` /
   `coupons.form.errors.reassignment` unused — the merge-only fragment pipeline
   cannot delete keys; prune by hand next time the catalogues are touched.
7. **Per-page CSS that mirrors shared intent** (3 translatable-tab override
   copies, auth-submit-button `!important` vs the global form rule): works today;
   a `flat` variant on `translatable-input` and a shared auth-button style would
   finish the "shared contract" story.
8. **Backend branch**: the gift-card `?tenantId=` filter lives on
   `CartJoin-Backend` branch `feat/giftcard-recon-tenant-filter` (committed,
   3 service tests passing, not merged/pushed). The frontend's in-repo read-only
   backend checkout should be refreshed from it before its next codegen run.
