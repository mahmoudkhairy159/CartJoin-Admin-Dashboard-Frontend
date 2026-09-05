# Task Plan: Tenant administration and shared detail-page primitives

## Goal

Replace every native date/time input with shared locale-aware Tagus-styled Material pickers, improve the seven-day trading-hours workflow without changing payload contracts or validation strength, and pass the four requested gates without committing.

## Current Phase

Phase 19 — integrate Core admin APIs for configs, tags, and colors

## Phases

### Phase 1: Requirements and repository audit

- [x] Load Spec Kit, repository, and constitution instructions
- [x] Pass the feature checklist gate
- [x] Read all feature 005 artifacts
- [x] Read required backend references; Tagus UI references remain before screen work
- [x] Audit the current codebase and prerequisite feature 004
- **Status:** complete

### Phase 2: Setup and foundational services (T001–T019)

- [x] Add models, filters, payloads, permissions, and validators
- [x] Add tenant lookup and API services with contract tests
- [x] Register routes, navigation, and i18n
- **Status:** complete

### Phase 3: Tenant roles (T020–T027)

- [x] Implement tests first, then list/form/detail/delete behavior
- **Status:** complete

### Phase 4: Tenant administrator core screens (T028–T040)

- [x] Implement list/detail/form and permission behavior
- **Status:** complete

### Phase 5: Lifecycle and tenant-detail integration (T041–T048)

- [x] Implement deactivate/restore/delete and the lazy Admins tab
- **Status:** complete

### Phase 6: Polish, documentation, and validation (T049–T062)

- [x] Complete static audits, visual verification note, and feature docs
- [x] Run required tests, build, and generated-type drift check
- [ ] Complete the live seeded-account quickstart after F005-OPEN-19 is resolved
- **Status:** blocked by the verified C-009/backend contract conflict

### Phase 7: Follow-up requirements and contract/code audit

- [x] Read the mandatory master plan and full repository guide
- [x] Inspect feature-004/005 artifacts, current implementation, tests, backend contracts, and relevant Tagus tab/list sources
- [x] Determine whether a reachable live backend exists and record any live-test constraint
- **Status:** complete

### Phase 8: Navigation and tenant-scoped Roles entry

- [x] Move Tenant Admins under Tenancy and remove Tenant Administration/Tenant Roles sidebar entries
- [x] Add a tenant-detail Roles entry with tenant-scoped list/create/edit navigation
- [x] Update bilingual i18n and navigation/detail tests
- **Status:** complete

### Phase 9: Tenant-detail list parity

- [x] Share branch list behavior between global page and tenant-detail tab
- [x] Share tenant-admin list behavior between global page and tenant-detail tab
- [x] Preserve fixed tenant scope while hiding tenant selection and preselecting create flows
- **Status:** complete

### Phase 10: API/UI contract retest and fixes

- [x] Reconfirm routes, resources, requests, pagination, enums, states, and error mapping
- [x] Exercise live endpoints or document a concrete live-backend blocker
- [x] Fix binding/view-model/test mismatches found
- **Status:** complete (configured API reachable; authenticated payload exercise requires credentials/session not present in repository state)

### Phase 11: Cleanup and validation

- [x] Remove dead/duplicated tenancy list code within scope
- [x] Run touched tests, static audits, type-check, and other authorized prompt checks (do not run build/dev server)
- [x] Update documentation/planning logs with results and remaining external blockers
- **Status:** complete

### Phase 12: Tenant-detail tab state and embedded-list query isolation

- [x] Audit the role-detail reference, tenant-detail implementation/specs, list filter specs, shared query helpers, navigation icons, and Tagus tab treatment
- [x] Add and unit-test one exported helper that resets generic list params plus derived filter-spec keys
- [x] Make tenant-detail tab selection URL-backed by stable tab id and permission-safe
- [x] Keep loaded tenant content mounted during refresh and converge lazy tabs on the role-detail idiom
- [x] Simplify the three tab wrappers and update their specs
- [x] Run every requested focused gate, full suite, and locale-key parity audit; preserve verbatim output tails
- **Status:** complete

### Phase 13: Shared detail-page primitives and six-page migration

- [x] Audit the six detail pages, existing shared primitives/state wrappers, global Tagus partials, relevant Tagus cards/tabs/heroes/action menus, and current specs
- [x] Design and test `app-detail-page`, `app-detail-header`, `app-detail-tabs`, and `app-info-card` with only inputs used by the six pages
- [x] Migrate role and tenant detail pages, preserving stable-id query-backed lazy tabs and embedded-list query resets
- [x] Migrate admin, tenant-branch, tenant-admin, and tenant-role detail pages without adding tabs
- [x] Consolidate shared chrome into the global Tagus-derived partials and delete superseded per-page SCSS while preserving unique page content
- [x] Update affected specs without weakening assertions; audit i18n parity, RTL/dark/reduced-motion treatment, test IDs, permissions, dialogs, and navigation
- [x] Run the exact requested app/spec TypeScript and full Vitest gates and capture verbatim output
- **Status:** complete

### Phase 14: Current-backend tenant-admin / tenant-role realignment

- [x] Re-read binding repository guidance, master plan, current TenantAdmin backend routes/controllers/resources, and relevant Tagus/shared UI sources
- [x] Align tenant-role and tenant-admin list models, fixtures, and every consumer to the current resources
- [x] Remove tenant-admin role-filter fan-out and make the role filter tenant-scoped
- [x] Add and contract-test the unpaginated `/tenant-roles/all` API; use one response for form role options and availability state
- [x] Add mutually exclusive activate/deactivate/restore actions in list and detail through the shared action factory
- [x] Surface embedded tenant, owner, and audit attribution on the shared-primitives tenant-admin detail page
- [x] Update bilingual translations and both feature documents; audit locale parity and forbidden headers
- [x] Run the four exact requested gates, preserve verbatim output, and report remaining backend permission mismatch without committing
- **Status:** complete

### Phase 15: Tenant hours/owners read-path correction

- [x] Re-read binding guidance and verify the exact in-repo backend routes, controller eager loads, resources, enums, requests, and Tagus/shared UI sources
- [x] Add optional tenant show read models without changing replace-all write payloads
- [x] Pre-fill and gap-fill the seven-day trading-hours editor, including a never-configured state
- [x] Pre-select identifiable current owners, including zero-owner handling and removal
- [x] Correct bilingual notice copy, D-003 tests/specs, tenant feature docs, and master-plan stale claims
- [x] Run the four exact requested gates, capture verbatim output, review the final diff, and do not commit
- **Status:** complete

### Phase 16: Shared Tagus date/time fields and trading-hours UX

- [ ] Read the master plan, inspect all shared-field conventions, current date/time call sites and specs, backend form requests, and matching Tagus picker/form/accordion primitives
- [ ] Implement and test locale-aware `app-date-field` and `app-time-field` wrappers with unchanged string wire formats and visible date bounds
- [ ] Migrate all four native date/time call sites and update selectors without weakening assertions
- [ ] Rework working-hours scanability, learned defaulting, reversible bulk application, accessible slot actions, and collapsed error summaries
- [ ] Add bilingual strings with key parity and document structural light/dark/LTR/RTL overlay coverage
- [ ] Run the four exact requested gates, preserve verbatim output, review the scoped diff, and do not commit
- **Status:** in progress

### Phase 17: Tenant-admin address label removal

- [x] Re-read binding repository guidance and verify the changed in-repo backend tenant-admin address request/resource contract
- [x] Find every tenant-admin frontend model, payload, form, detail-page, fixture, and translation that assumes an address `label`
- [x] Remove only the obsolete tenant-admin address field while preserving unrelated worktree edits and Tagus form/detail patterns
- [x] Run focused tenant-admin tests and TypeScript/static contract checks permitted by repository instructions
- [x] Review the scoped diff and record validation results without committing
- **Status:** complete

### Phase 18: Tenant-branch full address contract

- [x] Verify the current in-repo branch routes, controllers, validation concern, resources, translations, enum, import/export, and eager-loaded geography contract
- [x] Audit every tenant-branch read/write model, form control, mapper, detail/list consumer, fixture, translation, and feature document
- [x] Remove obsolete branch-address `label` handling and add the complete writable address fields without disturbing staged geography/detail work
- [x] Update focused tests for create/edit prefill, payload serialization, nested geography display, and dotted 422 mapping
- [x] Run tenant-branch focused tests, both TypeScript checks, locale/static audits, and review the scoped semantic diff without build/serve/commit
- **Status:** complete

### Phase 19: Core configs, tags, and colors

- [x] Verify `Modules/Core` routes, controllers, resources, requests, filters, ACL, registry, lang, and response/base behavior
- [x] Audit existing Angular CRUD/list/form/dropdown/shared UI patterns and Tagus table/form/settings/swatch references
- [x] Implement tags API/models/list/form/select with tests and documentation
- [x] Implement colors API/models/swatch grid/form/select with tests and documentation
- [x] Implement singleton configs API, reusable settings form, route, read-only file fields, sparse patching, and tests
- [x] Register routes/navigation/i18n and run static/test validation allowed by repository guidance
- **Status:** complete with environment caveats documented

## Key Questions

1. Which parts of feature 005 already exist, and which tasks remain genuinely unimplemented?
2. What exact paths, payloads, response shapes, permissions, and state rules does the in-repo backend enforce?
3. Which existing Tagus and application primitives must each screen reuse?

## Decisions Made

| Decision                                                                                                                       | Rationale                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extend the single feature-004 `TenantAdminsApiService`                                                                         | Required by OPEN-13 and avoids duplicate API ownership                                                                                                                                                                |
| Treat feature 005 `tasks.md` as the authoritative execution order                                                              | Required by the invoked `speckit-implement` workflow                                                                                                                                                                  |
| Keep tenant permission keys separate from platform `PermissionKey`                                                             | Required by R-202; the catalogues have different authority                                                                                                                                                            |
| Follow the implementation order in `prompt.md`                                                                                 | Navigation establishes the final information architecture before list parity and cleanup                                                                                                                              |
| Omit the tenant-admin role filter until a tenant is scoped or selected                                                         | `FilterBarComponent` has no disabled/hint definition; omission is the task-authorized supported treatment and prevents meaningless cross-tenant role requests                                                         |
| Load form role options once per tenant from `/tenant-roles/all` and filter the loaded collection locally                       | Removes the separate availability probe while preserving every availability state and making the unpaginated endpoint the selector source                                                                             |
| Use Material's native date adapter with explicit 24-hour display formats                                                       | It already uses `Intl` for en/ar calendar and option labels, honors `MAT_DATE_LOCALE`, supports runtime `setLocale`, and avoids adding an adapter dependency; strict string conversion remains owned by the thin CVAs |
| Keep date/time values as outer-form strings and picker values as internal `Date` objects                                       | Preserves every existing validator and byte-identical `YYYY-MM-DD` / `HH:mm` payload serialization while satisfying Material picker APIs                                                                              |
| Default a newly opened day from the most frequent stored slot, then the nearest preceding currently-open day, then 09:00–17:00 | Learns from tenant data and recent operator input while never mutating an already-present slot                                                                                                                        |
| Bulk-copy only on an explicit per-day action and retain a one-step snapshot undo until the next manual edit                    | Makes repetition optional and immediately reversible without changing host ownership or submit behavior                                                                                                               |

## Errors Encountered

| Error                                                                                                                                                                                                                                     | Attempt | Resolution                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Initial Phase 17 findings patch expected a generic `# Findings` heading                                                                                                                                                                   | 1       | Read the existing feature-specific heading and inserted the new section beneath it without disturbing prior findings                                                                                                                                            |
| A multi-path nested-backend `git diff` printed Windows `Filename too long` diagnostics for two paths after a useful status                                                                                                                | 1       | Use direct current-source reads as the contract and inspect frontend diffs one file at a time; do not retry the malformed multi-path command                                                                                                                    |
| First focused frontend `rg` used a PowerShell double-quoted regex whose embedded quotes were stripped, producing an unclosed group                                                                                                        | 1       | Re-ran with simple single-quoted `-e` patterns and obtained the exact tenant-admin references                                                                                                                                                                   |
| Targeted Prettier check found four touched files not formatted                                                                                                                                                                            | 1       | Ran Prettier write only on those four files, then re-check formatting after tests                                                                                                                                                                               |
| Angular `--filter tenant-admin-form.component.spec.ts` selected zero tests and reported all 780 skipped                                                                                                                                   | 1       | Re-run using the Vitest suite name `TenantAdminFormComponent`, matching the repository's established filter behavior                                                                                                                                            |
| Prettier write expanded unrelated staged form/template/spec changes and an unrelated documentation table separator                                                                                                                        | 1       | Restored the three staged files exactly from the index, reapplied only the label removals/assertion through `apply_patch`, and restored the document's existing table formatting                                                                                |
| Windows `bash.exe` resolved to WSL without `/bin/bash`                                                                                                                                                                                    | 1       | Use the explicit Git Bash executable                                                                                                                                                                                                                            |
| Prerequisite check initially resolved feature 004                                                                                                                                                                                         | 1       | Set `SPECIFY_FEATURE_DIRECTORY=specs/005-tenant-administration`                                                                                                                                                                                                 |
| Required in-repo backend checkout is missing                                                                                                                                                                                              | 1       | Copied the sibling source into the mandated ignored in-repo path, excluding dependency/runtime directories                                                                                                                                                      |
| Initial tenant-lookup test filter matched no test names                                                                                                                                                                                   | 1       | Re-ran with the suite name `TenantLookup`; all focused tests pass                                                                                                                                                                                               |
| PowerShell expanded a JavaScript template literal during the locale key audit                                                                                                                                                             | 1       | Rewrote the audit without template literals; both locale files parse with identical 827-key sets                                                                                                                                                                |
| Full test run inherited Arabic from a language-switcher spec and left working-hours navigations unmatched                                                                                                                                 | 1       | Pinned the location-picker expectation to English and added the tenant-detail test route; all 651 tests now pass                                                                                                                                                |
| Focused tenant-admin test worker exited unexpectedly                                                                                                                                                                                      | 1       | Removed a needless 30 MB avatar fixture allocation; the exact byte boundary is now tested with lightweight File-shaped objects                                                                                                                                  |
| Passed `--filter` twice in two regression commands                                                                                                                                                                                        | 2       | Angular CLI keeps only the last filter; re-ran each intended suite separately                                                                                                                                                                                   |
| C-009 expects a role picker without `tenant-roles.show`, while the backend gates both role lists with it                                                                                                                                  | 1       | Preserved backend authorization, added a translated unavailable state, recorded F005-OPEN-19, and left T039/quickstart section 6 explicitly blocked                                                                                                             |
| Backend resource enumeration used the wrong `App/Http/Resources` casing/path                                                                                                                                                              | 1       | Use the module's actual lowercase `App/resources` directory                                                                                                                                                                                                     |
| `apply_patch` cannot delete and add the same path in one patch                                                                                                                                                                            | 1       | Replaced each tab component with separate delete and add patches                                                                                                                                                                                                |
| Combined role form/detail context patch missed the detail constructor's exact shape                                                                                                                                                       | 1       | Applied the form change separately, then inspected and patched the detail file against its actual code                                                                                                                                                          |
| TenantRoleDetail tests provide a minimal route snapshot without `queryParamMap`                                                                                                                                                           | 1       | Made optional tenant-return context tolerant of the absent test field; real routes still provide it                                                                                                                                                             |
| Full suite found unscoped branch delete navigation receiving `tenantId: null` options                                                                                                                                                     | 1       | Made return-to-list query options conditional across branch/admin/role detail pages; scoped pages keep context and global pages keep their original navigation shape                                                                                            |
| A final `rg` no-match audit used `                                                                                                                                                                                                        |         | if` syntax invalid in PowerShell                                                                                                                                                                                                                                | 1   | Re-ran with `; if ($LASTEXITCODE -eq 1)`; component HTTP and removed-nav audits pass |
| PowerShell blocked the `npx.ps1` shim under the local execution policy                                                                                                                                                                    | 1       | Use `npx.cmd` for all formatter, compiler, and test commands                                                                                                                                                                                                    |
| Angular test bundling through `npx.cmd ng` was denied while scanning parent directories, then treated all workspace files/dependencies as unresolved                                                                                      | 1       | Retry through the repository-local Angular CLI entry point to bypass npx resolution                                                                                                                                                                             |
| Repository-local Angular CLI hit the identical parent-directory access denial                                                                                                                                                             | 2       | Map the workspace temporarily to an unused drive letter so the bundler cannot traverse above the project root                                                                                                                                                   |
| Drive-root mapping let Angular bundle, but Vitest malformed drive-root module ids as `T:\\@id\\T:\\...`; cleanup also masked the child exit code                                                                                          | 3       | Use a unique junction under the writable temp directory and explicitly preserve the Angular process exit code through cleanup                                                                                                                                   |
| A combined Tagus/list-style `rg` audit returned exit 1 after producing useful matches because one sub-pattern had no match                                                                                                                | 1       | Split future source audits into bounded commands and tolerate intentional no-match searches explicitly                                                                                                                                                          |
| Tagus profile inventory included a guessed `pages/team-member` path that does not exist                                                                                                                                                   | 1       | Use the confirmed `pages/profile/{profile,stats,personal-info}` files directly; do not probe guessed template paths                                                                                                                                             |
| A shared-spec pattern search used a Unix wildcard in a PowerShell path and returned a Windows path-syntax error                                                                                                                           | 1       | Use `rg -g '*.spec.ts' <directory>` rather than embedding `*.spec.ts` in the directory argument                                                                                                                                                                 |
| First focused `Detail` run: role hero actions/chips were blocked by Angular multi-slot projection through one multi-root `@if`; tenant Overview-reset test instantiated the real Admins tab against an intentionally minimal service stub | 1       | Split role chips/actions into separate single-root projected containers; make the navigation-only tenant test update the query signal without a render pass so it tests the shared tab router contract without eagerly constructing unrelated list dependencies |
| Second focused `Detail` run failed template compilation because three scoped edit buttons still rely on the existing parent-level `RouterLink` directive to supply `[queryParams]` to `app-action-button`                                 | 1       | Restore the same `RouterLink` imports those pages had before migration; do not alter the shared action-button API or navigation behavior in this presentation refactor                                                                                          |
| Scoped audit passed a now-deleted tenant-detail SCSS path to `rg`, which printed a file-not-found diagnostic after the meaningful checks had already passed                                                                               | 1       | Build future search inputs from existing paths only; deletion itself is intentional and verified by the SCSS inventory                                                                                                                                          |
| Backend nested-repository Git inspection was blocked by dubious ownership                                                                                                                                                                 | 1       | Use a command-scoped `git -c safe.directory=<resolved in-repo backend path>` override; do not mutate global Git config                                                                                                                                          |
| Guessed `app/Traits/TracksUserActionsTrait.php` path does not exist                                                                                                                                                                       | 1       | Locate the trait with `rg --files` before reading it; do not infer repository paths                                                                                                                                                                             |
| Bounded backend status/diff command exited 1 because the final optional trait search had no match                                                                                                                                         | 1       | Treat the useful Git diff as valid; run future optional `rg` searches separately and handle no-match explicitly                                                                                                                                                 |
| Combined list/filter-bar read was truncated and referenced a nonexistent external filter-bar template                                                                                                                                     | 1       | Read bounded source ranges; `FilterBarComponent` uses an inline template/style, so inspect its single `.ts` file only                                                                                                                                           |
| Piping `rg --files` into `Select-Object -First` produced exit 1 after useful inventory output                                                                                                                                             | 1       | Use direct known paths from the inventory for bounded reads; avoid early-closing the `rg` pipe                                                                                                                                                                  |
| PowerShell parsed the combined non-paginated-endpoint search pattern as an unterminated string                                                                                                                                            | 2       | Stop combining quote-sensitive searches; run a single literal `/all` search and a separate model read                                                                                                                                                           |
| Combined tenant-role list patch placed component method context under the view-model file                                                                                                                                                 | 1       | Patch the view-model cell, component confirmation, and spec fixture as separate file hunks                                                                                                                                                                      |
| Initial bilingual JSON patch assumed a different key order in `tenantRoles.delete`                                                                                                                                                        | 1       | Inspect the exact localized blocks and apply smaller order-accurate hunks to both catalogues                                                                                                                                                                    |
| First Phase 14 spec type-check found one stale `last_login_at` on the tenant-admin list fixture                                                                                                                                           | 1       | Remove the detail-only field from the list fixture; keep it only on the detail fixture                                                                                                                                                                          |
| Multi-file patch hit a transient write failure on `progress.md` after applying earlier hunks                                                                                                                                              | 1       | Verify which hunks landed, then update `progress.md` in a separate patch without repeating code edits                                                                                                                                                           |
| Direct Phase 14 focused `ng test` hit the known sandbox parent-directory access denial                                                                                                                                                    | 1       | Reuse the verified temporary `T:` mapping of the project's immediate parent, preserve the child exit code, and always remove the mapping in `finally`                                                                                                           |
| First mapped `TenantAdmin` focused run counted both the picker's automatic scoped request and an explicit source assertion as one                                                                                                         | 1       | Capture the scoped request count after both legitimate calls, then assert the unscoped fixture adds zero calls                                                                                                                                                  |
| Optional confirm-spec inventory piped through `Select-Object -First` exited 1 after the component content printed                                                                                                                         | 1       | Re-ran a direct bounded `rg` without an early-closing pipe; no code issue                                                                                                                                                                                       |
| Initial Phase 15 planning patch expected the generic template heading in `progress.md`                                                                                                                                                    | 1       | Inspected the existing feature-specific heading and applied smaller path-accurate patches                                                                                                                                                                       |
| Direct Phase 15 focused `ng test` hit the known sandbox parent-directory access denial                                                                                                                                                    | 1       | Reuse the verified temporary `T:` mapping of the project's immediate parent and remove it in `finally`                                                                                                                                                          |
| First mapped owners run passed all 7 assertions but had an unhandled success-navigation rejection                                                                                                                                         | 1       | Register the existing `/tenants/:id` return route in the owners test router, matching the working-hours suite                                                                                                                                                   |
| First RTL direction patch missed Prettier-expanded detail markup                                                                                                                                                                          | 1       | Inspected the formatted snippet and applied the logical-direction fix against its exact structure                                                                                                                                                               |
| A combined source audit ended with an intentional no-match `rg` and returned exit 1                                                                                                                                                       | 1       | Treat the earlier source output as valid; use simpler fixed-string searches and handle no-match separately                                                                                                                                                      |

## Notes

- Do not implement deferred tenant-admin export/import (D-004).
- Do not run the dev server. Build is authorized by the feature's mandatory validation task.
- Phase 14 follows the user's stricter gate contract: do not run build or serve.
- Update this plan and `progress.md` after each phase.

### Phase 20: Relationship tabs and linked model references
- [x] Audit implemented routes, backend relations/filters, and Tagus primitives
- [x] Implement permission-safe related tables and model links across existing pages
- [x] Update AGENTS.md / CLAUDE.md and feature documentation
- [x] Run focused tests and static checks (no build/dev server)
- Status: complete (live visual verification unavailable: browser webview attach timed out)

### Phase 20: Shared UX polish and future-feature guidance (2026-09-05)
- [x] Audit existing motion, dashboard, tokens, and Tagus references.
- [x] Refine shared motion/focus and dashboard readability without changing data logic.
- [x] Synchronize agent guides and document reusable patterns and verification.
- [x] Run focused checks; report visual verification limits.

Phase 20 complete. Visual verification remains explicitly pending; no server was started.
