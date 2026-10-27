# Feature Specification: Tenancy — Tenants

**Feature Branch**: `003-tenancy-tenants`

**Created**: 2026-08-21

**Status**: Draft

**Input**: User description: "Tenants feature for the Platform Admin dashboard (admin-api guard): list with server-side paging/filtering, detail, create, edit, toggle-is-active, async export/import — contract taken from `Modules/Tenant` route files, and ALL UI design ported from the Tagus template (its list tables, forms, cards, dialogs, tokens, dark mode and RTL behaviour). No invented visual design."

## User Scenarios & Testing _(mandatory)_

### User Story 1 — Find and review the tenants on the platform (Priority: P1)

A platform operator opens **Tenancy → Tenants** and sees every storefront business the marketplace hosts. Each row shows the tenant's logo (or its initials when no logo exists), its name, its short code, its business type, whether it is currently active, how many users belong to it, and when it was created. Contact details live on the tenant's detail screen, because the platform does not return them with the list (**R-001**).

The operator narrows the list three ways — a free-text search that matches name, code, email or phone; a business-type selector; and an active/inactive selector. Search still matches on email and phone even though neither is a visible column, so a tenant can be found by an address the list does not display. Every chosen filter is reflected in the page address, so a filtered view survives a reload and can be pasted to a colleague. Paging is done by the platform: the operator only ever receives the page they are looking at.

From any row the operator can open that tenant's detail screen, which presents the same identity and contact information in a readable summary alongside the actions their own grant permits.

**Why this priority**: The tenant list is the entry point to the entire tenancy area and is the source of the tenant picker every other cross-tenant screen in the application depends on. It is valuable on its own even if nothing on this screen can yet be edited.

**Independent Test**: Sign in as an operator who may view tenants, browse the list, apply each of the three filters individually and together, reload the browser to confirm the filters persist, page forward and back, and open a tenant's detail screen. Delivers value with every create/edit screen absent.

**Acceptance Scenarios**:

1. **Given** an operator permitted to view tenants, **When** they open the Tenants list, **Then** they see one server-supplied page of tenants showing identity, code, type, active state, user count and creation date. Phone and email are not columns on this screen (**R-001**); they appear on the detail screen.
2. **Given** the Tenants list, **When** the operator types a search term, **Then** the list re-queries the platform and shows only tenants whose name, code, email or phone matches, and the term appears in the page address.
3. **Given** the Tenants list, **When** the operator selects a business type and an active state, **Then** both filters are applied together by the platform and both appear in the page address.
4. **Given** a filtered list, **When** the operator reloads the browser, **Then** the same filters are applied and the same results are shown.
5. **Given** the operator is on page 4 and then applies a filter, **When** the results are fetched, **Then** the view returns to the first page rather than requesting a page that may not exist.
6. **Given** a filter combination that matches nothing, **When** the results arrive, **Then** the operator is shown a "no matches" state offering to clear the filters — distinct from the "no tenants exist yet" state, which instead offers to create one.
7. **Given** the operator requests a page beyond the last page, **When** the platform reports the true page count, **Then** the view recovers to a valid page rather than showing a broken empty table.
8. **Given** the list request fails, **When** the error is shown, **Then** the operator is offered a retry and remains signed in.
9. **Given** a tenant identifier that does not exist, **When** the operator opens its detail screen, **Then** a not-found state is rendered and the operator remains signed in.

---

### User Story 2 — Create and maintain a tenant record (Priority: P1)

A platform operator onboards a new storefront by opening the create form and supplying the tenant's name in both English and Arabic, its business type, whether it starts active, its phone number, optionally its email, optionally a short code, and optionally a logo image. On save they are confirmed and returned to the list with the new tenant present.

They can later edit any tenant. The edit form carries the same fields except the short code, which is fixed once the tenant is created and is therefore not offered. Validation failures reported by the platform are shown against the individual field that caused them — a duplicate phone against the phone field, a duplicate email against the email field, a missing Arabic name against the Arabic name tab — never as a single generic banner.

If the operator tries to leave either form with unsaved work, they are asked to confirm first. An operator may also delete a tenant. Because the platform applies no safeguard whatsoever for the tenant's users, branches or administrators, deletion demands that the operator type the tenant's name exactly before it can proceed.

**Why this priority**: Without create and edit, tenants can only be managed outside the product. Together with Story 1 this is the minimum viable tenancy management slice.

**Independent Test**: With permission to create and edit, create a tenant with both locale names and no logo, create a second with a logo, edit one without touching the logo, trigger a duplicate-phone failure and confirm it lands on the phone field, and delete a tenant by typing its name into the confirmation.

**Acceptance Scenarios**:

1. **Given** the create form, **When** the operator supplies English and Arabic names, a business type, an active state and a valid phone, **Then** the tenant is created, a success confirmation is shown, and the operator is returned to the list.
2. **Given** the create form, **When** the operator submits a phone number that is not a leading plus sign followed by 10 to 15 digits, **Then** the failure is shown against the phone field before the request is sent.
3. **Given** the create form, **When** the operator submits a phone or email already used by another tenant, **Then** the platform's uniqueness message is shown against that specific field.
4. **Given** the create form, **When** the operator omits the short code, **Then** the tenant is created successfully.
5. **Given** the edit form, **Then** no short-code field is presented and no short code is submitted.
6. **Given** the edit form for an existing tenant, **When** it opens, **Then** every field the platform returns is pre-filled with the tenant's current values.
7. **Given** either form, **When** the operator chooses a logo that exceeds the platform's maximum image size or is of an unsupported type, **Then** they are told before any upload is attempted and the form is not submitted.
8. **Given** either form with unsaved changes, **When** the operator navigates away, **Then** they are asked to confirm before the changes are discarded.
9. **Given** a tenant detail or list row, **When** the operator chooses to delete, **Then** a confirmation appears naming the tenant, stating the deletion is irreversible and unguarded, and requiring the tenant's name to be typed; the accept control stays disabled until the typed name matches exactly.
10. **Given** the delete confirmation, **When** the operator types a name that does not match and attempts to accept, **Then** nothing is submitted and the mismatch is indicated.
11. **Given** the delete confirmation with a matching name, **When** the operator accepts, **Then** the tenant is removed and the operator is returned to a refreshed list with a confirmation.
12. **Given** a create or update that succeeds, **When** the platform returns only a confirmation message and no record body, **Then** the interface still treats the operation as successful and does not depend on a returned identifier.

---

### User Story 3 — Switch a tenant's active state (Priority: P2)

A platform operator needs to suspend or restore a storefront quickly without opening the edit form. From the list row or the detail screen they activate a single labelled control that flips the tenant between active and inactive. Because the platform offers only a flip — there is no separate "deactivate" and "reactivate" pair — the operator is always shown a confirmation naming the tenant and the state it will move to, so an accidental second activation cannot silently undo the first.

The row's state is only updated after the platform confirms the change. If the platform refuses, the previous state remains on screen and the refusal is shown as a message.

**Why this priority**: Suspension is a routine operational action that would otherwise require a full form round-trip, but the list and forms are usable without it.

**Independent Test**: With edit permission, flip a tenant to inactive from the list, confirm the row and any open detail screen both reflect the new state, flip it back, and confirm that a refused flip leaves the displayed state unchanged.

**Acceptance Scenarios**:

1. **Given** an active tenant, **When** the operator activates the state control and confirms, **Then** the tenant becomes inactive and the change is reflected wherever its state is displayed.
2. **Given** the state control, **When** the operator opens the confirmation, **Then** the confirmation names the tenant and the state it will move to.
3. **Given** the state control, **When** the operator dismisses the confirmation, **Then** no change is requested and the displayed state is unchanged.
4. **Given** the platform refuses the change, **When** the refusal arrives, **Then** the previously displayed state is retained and the refusal message is shown.
5. **Given** an operator without permission to edit tenants, **Then** the state control is not offered at all.

---

### User Story 4 — Set a tenant's trading hours — **DEFERRED, out of scope for this feature**

A platform operator would open a tenant's trading-hours editor, mark each of the seven days open or closed with from/to time ranges, and save the complete week.

**Deferred because**: the platform exposes no way to read a tenant's currently recorded hours (**D-001**). An editor that cannot show current state is not an editor — it is a blind overwrite, and an operator who opens it and saves an incomplete week silently erases a schedule they were never shown. This story is withheld until the platform exposes a read path.

---

### User Story 5 — Assign a tenant's owners — **DEFERRED, out of scope for this feature**

A platform operator would open a tenant's owners editor, see the administrators belonging to that tenant, and select which of them are owners.

**Deferred because**: the same missing read path (**D-001**), in its more damaging form. The platform reports neither a tenant's owner set nor an owner flag on any administrator record anywhere, so nothing on the screen could indicate who the current owners are, and saving replaces the entire set. This story is withheld until the platform exposes a read path.

---

### User Story 6 — Export and import tenants in bulk (Priority: P3)

A platform operator exports the tenant list to a spreadsheet. The export honours whatever filters are currently applied, runs in the background, reports its progress, and offers a download only once it has finished. A finished export stops being downloadable after a period; when that happens the operator is offered a re-run rather than a link that fails.

The operator can also import tenants from a spreadsheet. Before committing, they can run a dry-run validation that reports what the import would do. The real import is accepted and processed in the background, and the operator is told so rather than being left waiting for a result the platform will not return.

**Why this priority**: Bulk operations are efficiency tooling on top of an otherwise complete feature.

**Independent Test**: With export permission and at least one tenant, apply a filter, start an export, watch it progress to completion, download it. Start an export against a filter that matches nothing and confirm no job is started. With import permission, run a dry-run validation and then a real import.

**Acceptance Scenarios**:

1. **Given** a filtered list, **When** the operator starts an export, **Then** the export is requested with the same filters currently applied.
2. **Given** a started export, **When** it is queued and then processing, **Then** the operator sees its progress and no download is offered.
3. **Given** a completed export, **When** the operator activates the download, **Then** the file is delivered.
4. **Given** an export that has expired, **Then** a re-run action is offered and no download link is shown.
5. **Given** an export that has failed, **Then** the failure is surfaced and a retry is offered.
6. **Given** an export whose filters match no tenants, **When** the platform refuses to start a job, **Then** the refusal message is shown and no progress reporting begins.
7. **Given** an export in progress, **When** the operator leaves the screen, **Then** progress reporting stops immediately.
8. **Given** an import file of an unsupported type or above the platform's maximum size, **Then** the operator is told before any upload is attempted.
9. **Given** a dry-run validation, **When** it completes, **Then** the preview it produces is presented, and an unexpected preview shape does not break the screen.
10. **Given** a real import, **When** it is accepted, **Then** the operator is told it is being processed in the background and is not shown progress the platform does not report.

---

### User Story 7 — Permission-aware navigation and actions (Priority: P1)

An operator only ever sees the parts of Tenancy their own grant covers. The **Tenancy** group appears in the navigation only when they may view at least one of its screens. Within the Tenants screens, the create, edit, delete, state-switch, export and import actions each appear only when the operator holds the matching grant. An operator holding only "view tenants" can browse and open detail screens and is offered no control that would fail on activation.

**Why this priority**: Shipping the screens ungated would present every operator with controls they cannot use. It is inseparable from Stories 1–3.

**Independent Test**: Sign in as a view-only operator and confirm no mutating control is reachable in the navigation, the list toolbar, the row actions, or the detail screen; sign in as a fully privileged operator and confirm every control is present.

**Acceptance Scenarios**:

1. **Given** an operator who may not view tenants, **Then** the Tenants screens are not reachable from the navigation and a direct visit is refused without ending the session.
2. **Given** a view-only operator, **Then** create, edit, delete, state-switch, export and import controls are all absent.
3. **Given** an operator who may view and export but not create, **Then** the export control is present and the create control is absent.
4. **Given** any operator, **When** the platform refuses an action on privilege grounds, **Then** the refusal is shown as a message and the operator remains signed in.

---

### Edge Cases

- The operator applies filters that match nothing — the "no matches, clear filters" state is shown, not the "create your first tenant" state.
- The operator lands on a page number beyond the last page, by reload or shared link — the view recovers to a valid page.
- The operator double-activates the state switch — the confirmation is the only guard, since the platform's flip has no idempotent equivalent; the control is disabled while a change is in flight.
- A tenant has no logo — an initials-based placeholder is shown rather than a broken image.
- A tenant's name is missing in one locale — the available locale is shown rather than an empty cell.
- Two operators edit the same tenant concurrently — the last save wins; the platform provides no conflict signal, so none is claimed.
- The operator types a near-match into the delete confirmation (trailing space, wrong locale's name) — treated as a mismatch; the accept control stays disabled and the mismatch is indicated.
- The tenant being deleted has a name in only one locale — the confirmation asks for the name it actually displays for that tenant, not a locale that has none.
- An export is requested whose filters match nothing — the platform refuses to start a job; the refusal is shown and no progress reporting begins.
- An export job started by a different operator is requested — reported as not found, presented as a not-found message rather than a privilege refusal.
- An export finishes but expires before the operator returns — the expired state offers a re-run, never a dead link.
- Progress reporting exceeds its retry budget without reaching a final state — the operator is offered a manual re-check rather than being polled indefinitely.
- The operator leaves a screen mid-poll — reporting stops immediately.
- A logo or import file is rejected locally — no request is sent at all.
- Deleting a tenant that still has users, branches or administrators — the platform applies no safeguard, so the typed-name confirmation and its explicit warning are the only guard (**D-002**).

## Requirements _(mandatory)_

### Functional Requirements

**Navigation and access**

- **FR-001**: A **Tenancy** navigation group MUST contain a **Tenants** entry, and MUST be rendered only when the operator may view at least one screen within it.
- **FR-002**: Each Tenants screen MUST be governed by its own permission: viewing for list and detail, creating for the create form, editing for the edit form and the state switch, deleting for deletion, exporting for export, and importing for import.
- **FR-003**: The state switch MUST be governed by the same edit permission the platform uses for it; no finer-grained gate that the platform does not enforce may be invented.
- **FR-004**: A direct visit to a screen the operator may not view MUST be refused without ending the session.
- **FR-005**: Permission gating MUST be treated and described as presentation only; it MUST NOT be relied on or documented as access control.
- **FR-006**: Each Tenants screen MUST be loaded only when it is first visited rather than as part of the application's initial load.

**Tenant list**

- **FR-007**: The list MUST retrieve exactly one page at a time from the platform; retrieving the full collection to page locally is prohibited.
- **FR-008**: The list MUST offer exactly the three filters the platform accepts — free-text search, business type, and active state — and MUST NOT offer any filter the platform does not accept.
- **FR-009**: All active filters and the current page MUST be held in the page address so a filtered view survives a reload and can be shared.
- **FR-010**: Changing any filter MUST reset the view to the first page.
- **FR-011**: Empty filter values MUST be omitted from the request rather than sent as blanks.
- **FR-012**: The list MUST present, per tenant: a logo or initials placeholder, name, short code, business type, active state, user count, and creation date. It MUST NOT present phone or email columns, because the platform's list query never selects those columns and returns them as empty on every row (**R-001**); both are shown on the detail screen instead.
- **FR-013**: No list column may be presented as sortable, because the platform accepts no sort instruction (see **A-001**).
- **FR-014**: Phone numbers MUST render left-to-right regardless of the surrounding reading direction, on the detail screen where they are shown.
- **FR-015**: Business type and active state MUST be rendered from the platform's own defined value sets with translated labels, never from values written by hand.
- **FR-016**: List results MUST NOT be retained across navigations and MUST be re-fetched after any change to a tenant.

**Tenant detail**

- **FR-017**: The detail screen MUST present the tenant's identity, contact details, business type, active state, slug, its name in each supported language, user count, and creation and update dates.
- **FR-018**: The detail screen MUST NOT render a trading-hours panel, an owners panel, or audit attribution, because the platform does not supply them (see **A-002**).
- **FR-019**: The detail screen MUST offer entry points to the edit form, the state switch, and deletion, each subject to its permission.

**Create and edit**

- **FR-020**: The create form MUST capture a name per supported locale, business type, active state, phone, and optionally email, short code and a logo image.
- **FR-021**: The edit form MUST capture the same fields except the short code, which MUST NOT be presented or submitted (see **A-003**).
- **FR-022**: No slug field may be presented or submitted; the platform does not accept one.
- **FR-023**: The interface MUST validate before submission that: a name is present for each supported locale and no longer than the platform's maximum; a business type is selected; an active state is selected; the phone is present and matches the platform's international format of a leading plus sign followed by 10 to 15 digits; and the email, when supplied, is well-formed.
- **FR-024**: A chosen logo MUST be restricted before upload to the image types the platform accepts and to the platform's maximum size for **this** resource, interpreted in the platform's own units — the limit used for administrator avatars MUST NOT be reused (see **A-004**).
- **FR-025**: When a logo is chosen, the submission MUST be sent in a form the platform can parse as a file upload; when none is chosen, a plain submission is acceptable (see **OPEN-3**).
- **FR-026**: Active state MUST be submitted in the platform's numeric boolean form.
- **FR-027**: Field-level validation failures returned by the platform MUST be mapped onto the corresponding field, including locale-scoped name fields.
- **FR-028**: Both forms MUST warn before navigation away from unsaved changes.
- **FR-029**: A successful create or update MUST be handled correctly even though the platform returns only a confirmation message and no record body.
- **FR-030**: Deleting a tenant MUST require the operator to type the tenant's name exactly before the confirmation can be accepted. The confirmation MUST name the tenant, MUST state that the deletion is irreversible, and MUST state that the platform applies no safeguard for the tenant's users, branches or administrators. The accept control MUST remain disabled until the typed name matches (see **D-002**).

**Active-state switch**

- **FR-031**: A single labelled control MUST flip a tenant between active and inactive and MUST invoke the platform's dedicated state action.
- **FR-032**: The control MUST always require a confirmation naming the tenant and its resulting state, because the platform's action is a flip rather than an explicit set.
- **FR-033**: The control MUST be disabled while a change is in flight, and the displayed state MUST NOT change until the platform confirms it.
- **FR-034**: A refused change MUST retain the previously displayed state and surface the platform's message.

**Trading hours and owners — deferred**

- **FR-035**: This feature MUST NOT present a trading-hours editor or an owners editor, and MUST NOT invoke the platform's trading-hours or owners write actions, for the reason recorded in **D-001**.
- **FR-036**: The tenant detail screen MUST NOT display, imply, or link to trading hours or owners, so that no operator is led to believe either is recorded or viewable through this application.
- **FR-037**: _(reserved — trading hours, deferred)_
- **FR-038**: _(reserved — trading hours, deferred)_
- **FR-039**: _(reserved — trading hours, deferred)_
- **FR-040**: _(reserved — trading hours, deferred)_
- **FR-041**: _(reserved — trading hours, deferred)_
- **FR-042**: _(reserved — owners, deferred)_
- **FR-043**: _(reserved — owners, deferred)_
- **FR-044**: _(reserved — owners, deferred)_
- **FR-045**: _(reserved — owners, deferred)_
- **FR-046**: _(reserved — owners, deferred)_
- **FR-047**: _(reserved — owners, deferred)_

**Export and import**

- **FR-048**: Export MUST be initiated as a background job carrying the list's currently applied filters, MUST report progress by polling, and MUST offer the download only once the job has completed.
- **FR-049**: Job status MUST be interpreted as the platform's status name rather than a numeric code, handling queued, processing, completed, failed and expired distinctly.
- **FR-050**: An expired export MUST offer a re-run action and no download link; a failed export MUST surface the failure with a retry.
- **FR-051**: An export whose filters match no tenants MUST surface the platform's refusal message and MUST NOT begin progress reporting.
- **FR-052**: Progress reporting MUST stop on any final state, MUST stop immediately when the operator leaves the screen, and MUST have a declared retry budget after which a manual re-check is offered.
- **FR-053**: Import MUST accept only the spreadsheet types the platform accepts, MUST enforce the platform's maximum file size before upload, and MUST allow the optional chunk-size and override options within the platform's accepted ranges.
- **FR-054**: A dry-run import validation MUST be offered as a separate action that starts a preview job, reports its progress, and presents the resulting preview defensively.
- **FR-055**: The real import MUST be presented as accepted-for-background-processing, with no progress reporting offered, because the platform provides no status source for it.

**Design fidelity**

- **FR-056**: Every screen, control and state in this feature MUST be composed from the application's established design system — its layout shell, tables, filter bars, cards, forms, dialogs, chips, tabs and design tokens — as ported from the reference template. No screen may introduce a second visual language, a bespoke palette, type scale, spacing scale, radius or shadow system, or a control designed from scratch.
- **FR-057**: Where no existing screen or control matches a need — specifically the type-the-name delete confirmation — it MUST be assembled from existing primitives of the same design system rather than designed independently.
- **FR-058**: Every screen MUST be verified in light appearance, dark appearance, and both reading directions, at narrow and wide widths, with narrow-width lists rendering as stacked cards consistently with the existing list screens.

**Cross-cutting behaviour**

- **FR-059**: Every list and detail screen MUST implement distinct loading, empty, filtered-empty, error-with-retry, and not-found states.
- **FR-060**: A refusal on privilege grounds MUST be surfaced as a message and MUST NOT end the session.
- **FR-061**: A request for a record that does not exist MUST render a not-found state and MUST NOT end the session.
- **FR-062**: A rate-limited request MUST be surfaced as a cooldown with a retry affordance.
- **FR-063**: Every destructive or irreversible action MUST be behind an explicit confirmation: the state flip behind a standard confirmation naming the tenant and its resulting state, and deletion behind the type-the-name confirmation of FR-030.
- **FR-064**: Every user-visible string MUST come from the translation layer with both English and Arabic copy present.
- **FR-065**: No request originating from this feature may carry a tenant-identifying header, and no tenant payload or list filter may carry a tenant identifier — the tenant record _is_ the scope, identified by its own identifier.
- **FR-066**: This feature MUST supply the tenant option source that every other cross-tenant screen in the application uses, drawn from the platform's dedicated tenant-dropdown source rather than by paging the full list.
- **FR-067**: No control anywhere in this feature may be gated on the two permissions the platform's catalogue declares but implements no behaviour for (see **A-005**).
- **FR-068**: Every poll, timer and subscription introduced by this feature MUST have explicit teardown.

### Key Entities

- **Tenant**: An independent storefront business hosted by the marketplace. Carries a translatable name, a short code fixed at creation, a business type drawn from a fixed set, an active state, a phone, an optional email, an optional logo, a count of users belonging to it, and creation and update timestamps. A tenant is the scope other records across the platform point at; it does not itself belong to a tenant.
- **Trading Week** _(deferred)_: A tenant's opening schedule across the seven days of the week. Recorded by the platform but not readable through it; out of scope for this feature (**D-001**).
- **Tenant Owner** _(deferred)_: An administrator of a tenant who is additionally designated its owner. Recorded by the platform but not readable through it; out of scope for this feature (**D-001**).
- **Export/Import Job**: A background unit of work started by an operator, identified by a job reference, progressing through queued, processing, and then one of completed, failed or expired. A completed export yields a downloadable file until it expires. A completed import validation yields a preview. Jobs are visible only to the operator who started them.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: An operator can locate a specific tenant among a large population using search and filters, and open its detail screen, in under 30 seconds.
- **SC-002**: An operator can onboard a new tenant end to end, from an empty list to a saved record, in under 2 minutes without consulting documentation.
- **SC-003**: 100% of the filters the platform accepts for the tenant list are available in the interface, and 100% of active filters survive a page reload.
- **SC-004**: 100% of field-level validation failures returned by the platform are displayed against the correct field, with zero surfaced only as a generic banner.
- **SC-005**: 100% of privilege refusals, not-found responses and rate-limit responses leave the operator signed in.
- **SC-006**: An operator holding only view permission is presented with zero controls that would fail on activation.
- **SC-007**: Zero tenant state changes appear on screen before the platform has confirmed them, and zero refused changes leave an incorrect state displayed.
- **SC-008**: Zero tenants are deleted without the operator having typed the tenant's name, and zero screens in this feature present trading hours or owners in any form.
- **SC-009**: Every list and detail screen demonstrably renders all five of its defined states.
- **SC-010**: Every user-visible string is available in both English and Arabic, with zero untranslated identifiers rendered.
- **SC-011**: Every screen passes visual verification in light appearance, dark appearance and right-to-left direction, at narrow and wide widths, with zero components that cannot be traced to the established design system.
- **SC-012**: An export job's progress reporting stops within one reporting interval of reaching a final state or of the operator leaving the screen, with zero reporting persisting afterwards.
- **SC-013**: Every list request retrieves exactly one page from the platform; zero screens retrieve a full collection to page locally.
- **SC-014**: Zero requests originating from this feature carry a tenant-identifying header, and zero payloads carry a tenant identifier field.
- **SC-015**: The list screen, the detail screen and both form screens each have automated coverage of their loading, empty, error, permission-gated and validation-failure behaviour; the delete confirmation has coverage proving it cannot be accepted without an exact name match; and the tenant data service has automated coverage asserting every address and verb against the platform's route definitions.

## Assumptions

- **A-001 — Sorting is not offered.** The platform's tenant list accepts filters and a page size only, with no client-controlled sort instruction; ordering is fixed. No column is made sortable, including the user count, which reads like a natural sort column. This narrows the originally stated "server-side paging, sorting and filtering" to what the platform supports.
- **A-002 — The detail response is thinner than it appears.** The platform's tenant detail definition names trading hours, owners, administrators and audit attribution, but its controller loads none of them, so none ever arrives. The detail screen renders only what actually arrives rather than empty panels. See **D-001**.
- **A-003 — The short code is create-only.** The platform's update rules contain no short-code rule and offer no path to change it after creation, so the edit form neither presents nor submits it.
- **A-004 — Image and file limits come from this resource's own rules.** The platform expresses its logo and import limits in kilobytes, and its logo limit for tenants is substantially larger than the administrator avatar limit. Both are enforced client-side converted to bytes, taken from this resource's rules rather than reused from another feature.
- **A-005 — Two catalogued permissions back no behaviour.** The platform's permission catalogue declares two tenant permissions with no route behind them. They remain grantable in the roles screen but no control in this feature checks them.
- **A-006 — Supported locales.** Exactly English and Arabic, consistent with the rest of the application.
- **A-007 — Page size.** The platform defaults to 10 records per page and accepts a caller-supplied size. The interface offers a small set of page-size choices held in the page address alongside the filters.
- **A-008 — Job visibility and lifetime.** Export and import-preview jobs are scoped to the operator who started them; another operator's job is reported as not found and presented as a not-found message. A completed export remains downloadable for the platform's declared retention window, after which the expired state applies.
- **A-009 — The real import returns no progress.** The platform accepts the import and returns a job reference with no status source. The interface reports acceptance rather than fabricating progress.
- **A-010 — Existing foundation is reused.** Session handling, permission gating, validation-error mapping, confirmation dialogs, image input, the paginated-list machinery, the background-job machinery, the not-found state, the application shell and the translation layer already exist from the authentication and administration slices and are reused rather than rebuilt.
- **A-011 — Design source.** The reference admin template already adopted by this application is the only visual source. Its list tables, forms, cards, dialogs, chips, tabs, dark-mode handling and reading-direction handling are ported as first-party code; its runtime and demo content are not adopted. Where this feature needs something the template has no equivalent for, it is composed from template primitives.
- **A-012 — Deletion reach.** Deletion is offered from both the list row and the detail screen; both route through the same typed-name confirmation. Whether the confirmation is a dialog or an inline step is a presentation decision left to planning.

## Resolved Decisions

- **D-001 — Trading hours and owners are deferred.** _(resolved 2026-08-21)_ The platform accepts writes for both but exposes no read path: its tenant detail controller loads neither relation, and no administrator record anywhere carries an owner flag. An editor that cannot show current state is a blind overwrite — an operator who opens it and saves an incomplete entry silently erases state they were never shown. **Decision: withhold both editors** (User Stories 4 and 5) from this feature. FR-035 and FR-036 make the exclusion testable, so the screens cannot reappear by accident.

  _Follow-up to raise with the platform team_: eager-load the tenant's trading hours and owners on the tenant detail response, and add an owner flag to the administrator record so owners are distinguishable elsewhere in the application. Both stories return to scope once either lands.

- **D-002 — Tenant deletion requires a typed name.** _(resolved 2026-08-21)_ The platform applies no protection against deleting a tenant that still has users, branches or administrators, and no equivalent of the protected-record rule that exists for roles. Deleting a tenant removes its trading hours automatically; the fate of its other dependent records is not stated. **Decision: offer deletion, guarded by a confirmation that requires the operator to type the tenant's name exactly** and that states the deletion is irreversible and unguarded (FR-030, FR-063). The friction is deliberately proportionate to an unbounded cascade.

  _Follow-up to raise with the platform team_: a dependent-record check on tenant deletion, so the guard is enforced rather than merely presented.

## Open Items

- **OPEN-3 — Submitting an update that carries a logo.** _**Closed 2026-08-21 by research finding R-003.**_ The application's shared write layer already implements method spoofing for exactly this case, and the administration slice already uses it. The tenant update reuses it unchanged; no new mechanism is needed.
- **OPEN-5 — The tenant list returns no contact details.** _(raised 2026-08-21 by research finding R-001)_ The platform's list query selects only identifier, code, image, type, active state and creation date, yet its list representation still emits `email`, `phone` and `updated_at` — so all three arrive empty on every row. FR-012 and FR-014 were amended to drop the phone and email columns and show them on the detail screen instead. Recommend the platform either select those columns for the list or stop advertising fields it never fills. Non-blocking; search still matches on both fields server-side.
- **OPEN-4 — Trading-hours range validation.** _(dormant — reopens with **D-001**)_ The platform validates that each trading-hours time value is well-formed but does not check that a range's start precedes its end, nor that ranges within a day do not overlap. Not actionable while the trading-hours editor is out of scope; recorded here so it is not rediscovered when User Story 4 returns. Both checks should be raised with the platform team alongside the **D-001** read-path request.
