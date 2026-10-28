# User Groups — Finance (read-only, cross-tenant)

Customer segments that price lists target. The platform admin sees **every tenant's** groups;
there is no write path on this guard. Verified against source 2026-09-05.

## Backend contract (verified against source)

`Modules/PriceList/routes/admin-api.php:11-14` — the file's own comment calls this surface
"cross-tenant oversight (read-only)":

| Verb | Path                             | Permission         |
| ---- | -------------------------------- | ------------------ |
| GET  | `/api/admin/v1/user-groups`      | `user_groups.show` |
| GET  | `/api/admin/v1/user-groups/{id}` | `user_groups.show` |

ACL: a single key, `user_groups.show` (`Modules/PriceList/config/acl.php:10`). Note the
**underscore** — it is `user_groups.show`, not `user-groups.show`, while the _route_ prefix is
hyphenated. This is exactly the case hard rule 8 exists for: import the key from
`@core/authorization/permission-keys`, never derive it from the path.

## Response shape

`UserGroupResource`:

```jsonc
{
  "id": 4,
  "tenant_id": 7, // legitimate on this surface (hard rule 1)
  "name": "Wholesale",
  "description": "…",
  "is_default": true, // real bool — `(bool)` cast in the resource
  "tenant": { "id": 7, "name": "Acme" }, // whenLoaded — may be absent
  "created_at": "…",
  "updated_at": "…",
  "member_count": 128, // whenCounted('users') — may be absent
}
```

Two conditionally-present keys. `tenant` and `member_count` are `whenLoaded`/`whenCounted`, so
neither can be assumed on a given row — render a fallback rather than a blank cell.

No enums, no money, no translatable fields.

## Filters

`UserGroupFilter` implements exactly four, and `indexFilters()` whitelists them:

| Param                      | Behaviour                                                                 |
| -------------------------- | ------------------------------------------------------------------------- |
| `search`                   | `name`, `description`, and the owning tenant's translated `name` / `code` |
| `tenantId`                 | exact `tenant_id`                                                         |
| `isDefault`                | cast to bool before comparison, so `0`/`1` both work                      |
| `dateRange[from]` / `[to]` | ignored unless it arrives as a **two-element array** on `created_at`      |

Sorting falls through to `BaseController`'s default allowlist — `id`, `created_at`, `updated_at`
only. `indexSortBy()` drops anything else silently, so the frontend must not offer a sort control
for `name` or `member_count`; it would look functional and do nothing.

## Implementation

A canonical list + detail pair with no write path.

| File                                                       | Role                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `features/user-groups/user-groups.permissions.ts`          | The generated `user_groups.show` key.                                                             |
| `features/user-groups/user-groups.routes.ts`               | Two lazy routes, `canMatch: [permissionGuard]`, `data: { permission, title, breadcrumb }`.        |
| `features/user-groups/services/user-groups-api.service.ts` | `CrudApiService` narrowed to index + show.                                                        |
| `features/user-groups/services/user-group-query.util.ts`   | The four whitelisted filters plus the three honoured sort fields, and nothing else.               |
| `features/user-groups/models/user-group-filters.model.ts`  | Query shape and `USER_GROUP_SORTABLE_COLUMNS`.                                                    |
| `features/user-groups/user-group-display.util.ts`          | Fallbacks for the two `whenLoaded`/`whenCounted` keys.                                            |
| `features/user-groups/pages/user-group-list/*`             | List with server-side paging, the owning-tenant column (plan §5), and empty/loading/error states. |
| `features/user-groups/pages/user-group-detail/*`           | Overview tab; the tenant name links to its detail route via `app-entity-link`.                    |

Filters live in the URL query, so a filtered cross-tenant view is shareable and survives reload
(plan §5).

## Intentionally unsupported

No create, edit, delete, toggle, export, or import — none of them have an endpoint on this guard.
No members tab: `member_count` is a count, not a page, and `/users` exposes no
`?userGroupId=` filter, so a members table would have to be faked. Registering one is blocked on
the open question below, per the relationship-navigation rule.

## Open question

**UG-OPEN-1 — no way to list a group's members.** `member_count` tells the operator a group has
128 users but offers no path to them: `UserFilter` has no `userGroupId`, and the group's `show`
response embeds no user ids. Adding `?userGroupId=` to the admin `UserFilter` would let the detail
page carry a proper related-users tab reusing the canonical user list. Until then the count is
terminal, and that is deliberate — never an unfiltered table or a guessed endpoint.

## Tests

`features/user-groups/services/user-groups-api.service.spec.ts`,
`user-groups.routes.spec.ts`, and a spec per page. Coverage: exact paths and verbs, only the four
whitelisted filters on the wire, the two-element `dateRange` array, sort dropped for a
non-allowlisted field, the absent `tenant` / `member_count` fallbacks, permission gating, and the
empty/loading/error branches.

## Backend adjustment — 2026-09-10 design audit (closes UG-OPEN-1)

- `Modules/User/App/Models/User.php`: `userGroups(): BelongsToMany` over `user_group_members`
  (inverse of `Modules/PriceList/App/Models/UserGroup::users()`).
- `Modules/User/App/Filters/UserFilter.php`: `userGroupId($id)` → `whereHas('userGroups', id = ?)`.
- `Modules/User/App/Http/Controllers/Admin/UserController.php`: `indexFilters()` = base whitelist
  - `userGroupId` (the base `BaseController::indexFilters()` would otherwise drop it).
- Frontend: `UserFilters.userGroupId` + `USER_FILTER_SPEC`, `users-api.service.ts` forwards it, and
  the detail page's `relatedTabs` now leads with a **Users** tab (`nav.users`, gated on
  `USERS_PERMISSIONS.show`, scope `{ userGroupId }`) ahead of Price lists. `member_count` keeps its
  hint copy; the tab is the drill-down.
- Specs updated: `user-group-detail.component.spec.ts` (two tabs, lookup by id), `user-list` and
  `tenant-detail` reset-param sets include `userGroupId`.
