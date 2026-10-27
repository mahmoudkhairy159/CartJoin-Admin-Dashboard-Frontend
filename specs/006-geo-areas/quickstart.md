# Quickstart: Geo / Areas

## Where things are

| What                          | Where                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------- |
| Route contract (ground truth) | `Laravel-Multitenancy-Ecommerce-Single-DB/Modules/Area/routes/admin-api.php` |
| Feature code                  | `src/app/features/geo/`                                                      |
| Shared cascade picker         | `src/app/shared/components/geo-cascade/`                                     |
| Types                         | `src/app/domain/models/geo.model.ts`                                         |
| Feature doc                   | `admin-dashboard-frontend-documentation/features/area.md`                    |

## Screens

| Route                     | Screen   | Permission         |
| ------------------------- | -------- | ------------------ |
| `/geo/countries`          | list     | `countries.show`   |
| `/geo/countries/new`      | create   | `countries.create` |
| `/geo/countries/:id`      | detail   | `countries.show`   |
| `/geo/countries/:id/edit` | edit     | `countries.update` |
| `/geo/states…`            | as above | `states.*`         |
| `/geo/cities…`            | as above | `cities.*`         |

## Six things that will bite you

1. **`longitude` and `latitude` are strings.** Sending a JSON number fails validation with "must be
   a string". Responses echo DB precision (`"46.6753000"`), so never string-compare a submitted
   value against the response to detect a change.
2. **`PUT` is a full replacement.** No rule anywhere is `sometimes`; every required field must be
   resent on every update.
3. **The toggle is a real server-side flip and is not idempotent.** Disable the control, wait, then
   refetch. The response carries no status.
4. **Deleting a country deletes its states and cities.** Silently, with a message-only 200. The
   confirmation must say so.
5. **Dropdown feeds default to ten rows** ordered `created_at desc`. Always send `per_page`.
6. **Sync export can return JSON 400 inside a blob.** Read the blob as text and parse it before
   deciding it was an error.

## Reusing the cascade elsewhere

```html
<app-geo-cascade
  [countryControl]="form.controls.country_id"
  [stateControl]="form.controls.state_id"
  [cityControl]="form.controls.city_id"
  [levels]="['country', 'state', 'city']"
/>
```

Changing a parent clears every level beneath it. A dependent level with no parent is disabled and
says why. Options come from `…/list-dropdown` filtered by the parent id, cached per parent and per
locale, and include inactive rows (this surface manages them).

## Commands

```bash
npm run gen:types:check
```

```bash
ng test
```

```bash
ng build
```
