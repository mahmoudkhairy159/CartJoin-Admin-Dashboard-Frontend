# Feature Flags — Platform (board, no CRUD)

Platform rollout switches. Admin-only by design: a tenant never flips one for itself. The screen is
a board of switches, not a list with a form. Verified against source 2026-09-05.

## Backend contract (verified against source)

`Modules/Settings/routes/admin-api.php`, `FeatureFlagController`:

| Verb | Path                                         | Permission                      |
| ---- | -------------------------------------------- | ------------------------------- |
| GET  | `/api/admin/v1/settings/feature-flags`       | `settings.feature-flags.show`   |
| PUT  | `/api/admin/v1/settings/feature-flags/{key}` | `settings.feature-flags.manage` |

Two ACL keys (`Modules/Settings/config/acl.php:53-64`), and the split matters: `show` renders the
board read-only, `manage` unlocks the switches.

## Response shape — the one non-standard envelope

`FeatureFlagCollection::toArray()` wraps rows under **`feature_flags`**, not the platform's usual
`data`:

```jsonc
{ "success": true, "statusCode": 200, "data": { "feature_flags": [ … ] } }
```

This is neither of the two shapes C1 describes, so `ApiClient`'s list normalisation does not apply.
`FeatureFlagsApiService.all()` unwraps `feature_flags` and also accepts a bare array, so a future
collection change degrades to a working board rather than a blank one. Both paths are covered by
specs.

Each row (`FeatureFlagResource`):

```jsonc
{
  "id": 1,
  "key": "checkout.split_tender",
  "display_name": "Split tender checkout", // from SettingsRegistry, falls back to `key`
  "tenant_id": null, // null = the platform-wide default row
  "scope": "platform", // derived: tenant_id === null ? platform : tenant
  "is_enabled": false, // real bool
  "updated_at": "…",
}
```

`scope` is computed by the resource from `tenant_id`; it is not a stored column and not an enum.

## Write contract

`UpdateFeatureFlagRequest`:

- `is_enabled` — **required**, boolean.
- `tenant_id` — nullable integer, `exists:tenants,id`. Legitimate in the body here (hard rule 1):
  the platform admin is cross-tenant and must be able to target any tenant's override. Omitting it
  flips the flag platform-wide.
- The **key is not a body field** — it comes from the route segment and is checked against
  `SettingsRegistry` in `withValidator`. An unknown key returns **422 with `errors.key`**, not a 404.

## Behaviour — what shapes the screen

- **Only persisted rows are listed.** `FeatureFlagService::all()` returns rows that exist; a
  registry flag nobody has flipped yet has no row and does not appear. It uses its registry default
  (false in v1) and joins the board the first time it is written. The empty state says so rather
  than implying the platform has no flags.
- **The board is the whole feature.** No create, no delete, no detail route, no export/import, no
  paging or filtering — none of them have an endpoint.
- **Read-only is a first-class state.** Without `settings.feature-flags.manage` every switch is
  `disabled` and `toggle()` refuses to write. That is UX, not security (hard rule 5) — the server
  re-checks the middleware on every PUT.

### Optimistic write and revert

`mat-slide-toggle` moves itself on click. Leaving the model untouched and relying on "the binding
never changed" does **not** put it back after a rejected request: Angular only writes an input when
the bound value changes, so an unchanged `is_enabled` means no write-back and the row is left
rendering the opposite of the truth.

The component therefore writes the new value into the signal _before_ the request and restores the
previous value on error, which makes the revert a real binding change the switch honours. A spec
asserts the rendered `aria-checked` after a rejected flip, not just the model.

Concurrency: a key with an in-flight write is added to `savingKeys`, which disables its own row and
makes `toggle()` a no-op — so a double-click cannot queue two writes for the same flag.

Errors are toasted by class: a 4xx shows the server's own message (including the 422 for an unknown
key), a 5xx shows generic `errors.server` rather than leaking a driver-level string.

## Implementation

| File                                                                | Role                                                                                                     |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `features/feature-flags/feature-flags.permissions.ts`               | The two generated keys.                                                                                  |
| `features/feature-flags/feature-flags.routes.ts`                    | One lazy route, `canMatch: [permissionGuard]` on `show`.                                                 |
| `features/feature-flags/services/feature-flags-api.service.ts`      | `all()` / `update()`. Not a `CrudApiService` — there is no CRUD to inherit.                              |
| `features/feature-flags/services/feature-flags-api.service.spec.ts` | Envelope unwrap (both shapes), path and body for platform-wide vs. tenant-scoped flips, 422/403 mapping. |
| `features/feature-flags/pages/feature-flags-page/*`                 | The board, its per-scope counts, and the states.                                                         |

### Tagus references

No Tagus screen is a 1:1 match for a switch board. Composed from primitives: `mat-card.tagus-card`
with the standard `.border-bottom` header, the Tagus `badge` chip for scope, and the shared
`app-empty-state` / `app-error-state` / `app-loading-block`, all of which are existing ports.
Colours, radii and the reduced-motion rule come from `src/styles/_tokens.scss` and
`src/styles/_motion.scss` — no new palette.

## Tenant-scoped flips — current limitation

The API accepts `tenant_id`, and tenant-scoped rows render with their scope chip and tenant id, but
the board offers **no control to create one**: `toggle()` always sends a platform-wide flip. An
operator can flip an existing tenant override, not mint a new one. Adding a "override for a
tenant…" action means a tenant picker plus a decision about how an override and its platform
default are shown together, which is a screen design rather than a wiring change. Recorded here
rather than half-built.

## Tests

`npx ng test --include "src/app/features/feature-flags/**/*.spec.ts"` — 15 specs across the service
and the component. Component coverage: rendering with per-scope counts, the load error and retry,
successful flip replacing the row with the server copy, **the rejected-flip revert including the
rendered switch**, 5xx copy, the in-flight no-op, read-only disabling every switch and refusing to
write, and the empty state.
