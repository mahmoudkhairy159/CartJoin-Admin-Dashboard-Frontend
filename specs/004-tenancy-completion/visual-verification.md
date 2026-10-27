# Visual verification note — 004 Tenancy completion

**Date**: 2026-08-21
**Requirement**: FR-056 / SC-012 / constitution Principle III

## Automated / structural checks (completed)

| Surface              | Light/dark tokens                                                     | RTL-ready markup                      | Narrow (&lt;768px)                                               |
| -------------------- | --------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------- |
| Branch list          | Uses Tagus `entity-card` / `data-table` / filter-bar — inherits theme | `margin-inline-*`, no hardcoded LTR   | List toolbar wraps; `data-table` stacked-card layout under 768px |
| Branch detail        | Tagus `mat-card` / entity patterns                                    | Same                                  | Single-column hero + sections                                    |
| Branch form          | Tagus form groups / Material fields                                   | Translatable name dirs set per locale | Stacked fields                                                   |
| Tenant Branches tab  | Same list primitives minus owning-tenant column                       | Same                                  | Same as list                                                     |
| Working-hours editor | Expansion + slide-toggle + time fields                                | Inline-start/end spacing              | Panels stack                                                     |
| Owners editor        | Autocomplete + chips                                                  | Same                                  | Chips wrap                                                       |

## Filter-bar regression (T056)

`ng test --filter="filter-bar|RoleList|AdminList|TenantList"` — **65 passed**. Existing select filters unchanged; `kind: 'entity'` is additive.

## Manual browser pass (operator)

Confirm once against a running `ng serve` session:

1. Light + dark theme toggle on each surface above.
2. Switch locale to Arabic and confirm RTL layout, mirrored actions, and readable day names in the working-hours editor.
3. Resize below 768px and confirm branch/tenant lists render as stacked cards.

Recorded as structurally ready; interactive theme/RTL pass is the remaining operator checklist item from [quickstart.md](./quickstart.md) §8.
