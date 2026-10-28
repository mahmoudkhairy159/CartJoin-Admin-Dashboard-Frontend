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

| Need | Use |
|---|---|
| Data table (sort/page/empty/loading, cell templates, `reference` links) | `app-data-table` + `DataTableColumn` |
| Search/filter/sort toolbar | `app-filter-bar` (config-driven) |
| Status/badge | `app-status-chip` (`labelMap` + semantic variant) |
| Confirm / type-to-confirm dialogs | `createConfirmAction()` / `TypeToConfirmDialogComponent` |
| Toasts | `ToastService` (the only MatSnackBar consumer) |
| Empty / error / not-found / loading | `app-empty-state`, `app-error-state`, `app-not-found-state`, `app-loading-block`, `app-skeleton` |
| Detail page scaffold | `app-detail-page` + `app-detail-header` + `app-detail-tabs` |
| List page state (URL query → fetch) | `ListPageController` (`@shared/utils/list-page.ts`) |
| CRUD routes quartet | `createCrudRoutes()` (`@shared/utils/crud-routes.ts`) |
| Searchable paginated dropdown | `app-entity-select` (needs a `/list-dropdown` endpoint) |
| Cross-entity links | `app-entity-link` (+ `shared/utils/entity-destinations.ts`) |
| Exports / imports | `app-export-button`, `app-import-dialog` (async + sync modes live in `CrudApiService`) |
| Charts | `app-chart` (the single ApexCharts consumer; type/series/colors in, theme+RTL handled) |
| Field wrappers | `money-input`, `date-field`, `time-field`, `password-field`, `translatable-input`, `timezone-select`, `entity-select` |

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
4. **Model** — hand-written interface in `@domain/models` (money is a *string*).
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

| Metric | Before | After |
|---|---|---|
| Prettier check | 966 files failing (CRLF churn) | 0 |
| ESLint | not installed | flat config, 0 problems, in CI |
| CI | none | GitHub Actions: format → lint → build → test |
| Committed secrets | Google Maps key in both env files | stripped (**rotate the old key in GCP — still required**) |
| Route config | duplicate `banners`/`flash-sales` entries | removed |
| Copy-pasted action factories | 6 near-identical (~470 lines) | 1 shared factory |
| Detail-page load scaffold | ~30 screens × ~45 lines | `createDetailPage` (30 screens migrated) |
| Duplicated field labels | 69 caption+mat-label pairs + 3 wrappers | one-label convention everywhere |
| Compiled global CSS | 527,884 B | 434,811 B (−17.6%) |
| Initial bundle (raw) | ~1.32 MB | ~1.22 MB (budget warn still open — see §6) |
| Tracked junk | `({`, `type`, 150+ KB process docs, `bun.lock`, `.claude-flow` | removed, `.gitattributes`/`.editorconfig` enforce LF |
| Tests | 332 files / 2,936 | 337 files / 2,977 (+ specs for status-chip, confirm-dialog, confirm-action, resource-actions, detail-page) |
| Largest components | 815 / 711 / 689 / 653 lines | 720 / 678 / 606 / 495 (pure logic extracted to `*-view.ts` / `*-payload.ts`) |
| Teardown | 9 one-shot subscribes unguarded | `takeUntilDestroyed` everywhere |
| Apexcharts | audit hypothesis of runtime duplication was **wrong** — `ng-apexcharts` 3.x splits `client`/`core`/`ssr` variants into separate lazy chunks, but only the client variant is ever fetched | no change needed; optional follow-up below |

## 6. Remaining risks & recommended next steps

1. **Rotate the leaked Google Maps key in GCP** (the code no longer contains it,
   but git history does; the key must be considered public). Restrict the
   replacement by HTTP referrer.
2. **Initial budget still warns** (1.22 MB vs the 700 kB warn / 1.5 MB error).
   The CSS win is banked; the rest is eager JS (Material + core + layout).
   Options: render the login shell before Material, split the dashboard route
   further, or consciously raise the warn threshold with a documented decision.
3. **Vendored Tagus SCSS** is ~17k → now pruned but still large; the deepest win
   would be converting remaining global pages to component-scoped styles — a
   dedicated design-system pass, not a drive-by.
4. **E2E tests** (Playwright) — deferred by decision; unit/component coverage is
   strong but no browser-level flow tests exist.
5. **Documented-in-code semantics to revisit** (all spec'd, none bugs):
   `markNotFound()` vs in-flight loads; stale `errorMessage` after recovery;
   `onError` suppression requiring literal `true`.
6. **Feature conversions noted during the taxonomy sweep**: coupon-form's static
   tenant box could become a searchable select with a reassignment flow (needs
   the coupon update endpoint to accept `tenant_id`); gift-card reconciliation
   uses an in-memory tenant `mat-select` where siblings use `app-entity-select`
   (its endpoint takes no query params — needs backend support).
7. **Per-page CSS that mirrors shared intent** (3 translatable-tab override
   copies, auth-submit-button `!important` vs the global form rule): works today;
   a `flat` variant on `translatable-input` and a shared auth-button style would
   finish the "shared contract" story.
