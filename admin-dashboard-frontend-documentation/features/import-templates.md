# Import Templates — Platform (starter spreadsheets)

The four `.xlsx` files an operator starts a bulk import from. Not a screen: the templates are
surfaced **inside the import dialog** of the resource they belong to, which is the only place an
operator wants one. Verified against source 2026-09-05.

## Backend contract (verified against source)

`Modules/Core/routes/admin-api.php:57-62`, `ImportTemplateController`:

| Verb | Path                                   | Permission              |
| ---- | -------------------------------------- | ----------------------- |
| GET  | `/api/admin/v1/import-templates`       | `import-templates.show` |
| GET  | `/api/admin/v1/import-templates/{key}` | `import-templates.show` |

One ACL key covers both — the controller applies
`permission:import-templates.show` to `index` and `download` together.

## The four keys

`ImportTemplateController::TEMPLATES` is a hard-coded constant, not a table:

| Key             | File                        |
| --------------- | --------------------------- |
| `users`         | `import-users.xlsx`         |
| `admins`        | `import-admins.xlsx`        |
| `tenants`       | `import-tenant.xlsx`        |
| `tenant-admins` | `import-tenant-admins.xlsx` |

Anything outside that map is a **404**. There is deliberately no template for vendors or tenant
branches, both of which do have import dialogs — so the dialog must be able to render _without_ a
template link rather than offering one that is guaranteed to fail.

(`TENANT_TEMPLATES` also exists on the controller but is the tenant guard's map — not this surface.)

## Response shapes

`index` returns a **plain array under `data`** — built inline in the controller, with no Resource
class and no pagination envelope:

```jsonc
{
  "success": true,
  "statusCode": 200,
  "data": [
    {
      "key": "users",
      "name": "Users",
      "filename": "import-users.xlsx",
      "download_url": "https://…/api/admin/v1/import-templates/users",
    },
  ],
}
```

`download` streams the workbook as
`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.

**`download_url` is not navigable.** The route sits behind `auth:admin-api`, so a plain anchor
would send no bearer token and come back 401. The field is typed because the payload carries it,
but the only correct fetch is `ImportTemplatesApiService.download()`, which goes through
`ApiClient.getBlob` and therefore through the auth interceptor. The affordance in the UI is a
`<button>` styled as a link for exactly this reason.

## Two distinct 404s

`download` returns 404 both for an unknown key **and** for a known key whose file is missing from
`public/import-templates/`. The second is a deployment gap, not operator error, and the dialog says
so — `export.import.template.missing` names the condition and points at publishing the file, rather
than showing a generic failure the operator can do nothing with.

## Implementation

Delivered as a capability of the shared import dialog, not a nav destination.

| File                                                                      | Role                                                                                                                   |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `features/import-templates/import-templates.permissions.ts`               | The single generated `import-templates.show` key.                                                                      |
| `features/import-templates/services/import-templates-api.service.ts`      | `all()` and `download(key)`. The key is `encodeURIComponent`-escaped so a caller cannot break out of the path segment. |
| `features/import-templates/services/import-templates-api.service.spec.ts` | Array unwrap, blob response type, key encoding.                                                                        |
| `shared/components/import-dialog/import-dialog.component.ts`              | Optional `templateKey` on `ImportDialogData`; renders the link, fetches, saves the blob, and names the 404.            |

Wired at the three call sites whose resources have a template **and** an import dialog in this app:

| Call site                            | `templateKey` |
| ------------------------------------ | ------------- |
| `features/admins/pages/admin-list`   | `admins`      |
| `features/users/pages/user-list`     | `users`       |
| `features/tenants/pages/tenant-list` | `tenants`     |

`tenant-admins` has a template on the backend but **no import UI here** — export/import is
intentionally absent from that screen (see `tenant-admins.md`, D-004), so there is nowhere to hang
the link. Vendors and tenant branches have import dialogs but no template; both render the dialog
unchanged, with no link.

## Gating

`canDownloadTemplate()` is `templateKey && permissions.has(role, 'import-templates.show')`. Hiding
the link from an admin who cannot call the route only avoids offering a guaranteed 403 — the server
re-checks the middleware (hard rule 5).

## Intentionally unsupported

No standalone screen, no nav entry, and no use of `GET /import-templates` (the list) in the UI. The
key set is a backend constant, so listing it would render four rows that never change and are
already reachable from the dialog that needs them. The list endpoint is implemented and tested in
the service so a future template manager has it, but nothing calls it today.

## Tagus references

The link block reuses the dialog's existing `.app-dialog__status` recipe — Tagus's `#EEF0F7`
1px border at 10px radius with the hera-blue leading icon — so it reads as part of the same dialog
rather than a new element. Dark theme swaps the border to `#262B33` alongside the sibling blocks.

## Tests

Service: `features/import-templates/services/import-templates-api.service.spec.ts` (3).
Dialog: the `starter-spreadsheet link` block in
`shared/components/import-dialog/import-dialog.component.spec.ts` (5) — no link without a
`templateKey`, no link without the permission, the fetch going through the API with
`responseType: 'blob'`, the 404 named as a missing template, and a second click ignored while a
download is in flight. The dialog specs run the **real** error interceptor, so the component sees
the mapped `ApiError.statusCode` it actually branches on rather than a raw `HttpErrorResponse`.
