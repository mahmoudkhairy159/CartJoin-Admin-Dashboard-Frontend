# Feature Specification: Tenancy — Branches, Trading Hours & Owners

**Feature Branch**: `004-tenancy-completion`

**Created**: 2026-08-21

**Status**: Draft

**Input**: User description: "Tenant module completion for the Platform Admin dashboard (admin-api guard): (1) Tenant Branches — cross-tenant list with server-side paging and filtering plus an owning-tenant column and tenantId filter, detail, create, edit, delete, list-dropdown, by-tenant scoped view, async export/import; (2) the Tenant working-hours editor and Tenant owners editor previously deferred as D-001, now built with explicit replace-not-amend warnings by user decision even though the backend still exposes no read path; (3) a Branches tab on the tenant detail screen using the by-tenant endpoint. Contract from `Modules/Tenant` route files, controllers, resources and form requests. ALL UI ported from the Tagus template and the already-built shared blocks. No invented visual design."

## Context

This feature completes the Tenant module. Feature 003 delivered the Tenants list, detail, forms, state flip and bulk tooling; it deferred the trading-hours and owners editors as **D-001** because the platform exposes no way to read either back. That gap is unchanged — verified again on 2026-08-21: the tenant detail controller still eager-loads nothing, and no administrator record anywhere carries an owner flag. **The decision to build them anyway is the product owner's, taken with the hazard stated.** It is recorded as **D-003** and is not a claim that the underlying problem was solved.

Branches introduce something genuinely new to this application: the first **cross-tenant** list, where each row belongs to a different tenant and the owning tenant must never be ambiguous.

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Browse branches across every tenant (Priority: P1)

A platform operator opens **Tenancy → Branches** and sees the physical locations of every tenant on the marketplace. Because a branch belongs to exactly one tenant and the list spans all of them, **every row shows its owning tenant** — logo, name — so a branch's scope is never in doubt.

The operator narrows the list by free-text search and by owning tenant — the two filters the platform actually applies (**B-004**). Both are held in the page address, so a filtered view survives a reload and can be shared. Paging is done by the platform.

From any row the operator can open the branch's detail screen, which shows its name, its full address with map coordinates, its owning tenant, and audit attribution.

**Why this priority**: The cross-tenant branch list is the reason this feature exists, and it establishes the owning-tenant pattern every later cross-tenant screen in the application will clone.

**Independent Test**: Sign in as an operator who may view branches, browse the list, apply each filter individually and together, reload to confirm they persist, page forward and back, and open a branch's detail screen.

**Acceptance Scenarios**:

1. **Given** an operator permitted to view branches, **When** they open the Branches list, **Then** they see one server-supplied page of branches, and **every row displays its owning tenant**.
2. **Given** the Branches list, **When** the operator filters by owning tenant, **Then** only that tenant's branches are shown and the tenant appears in the page address.
3. **Given** the Branches list, **When** the operator combines a search term and a tenant, **Then** both are applied together by the platform and both appear in the page address.
3a. **Given** the Branches list, **Then** no created-by, updated-by or creation-date-range control is offered, because the platform applies none of them (**B-004**).
4. **Given** a filtered list, **When** the operator reloads, **Then** the same filters apply and the same results are shown.
5. **Given** the operator is on a later page and applies a filter, **When** results are fetched, **Then** the view returns to the first page.
6. **Given** a filter combination matching nothing, **Then** a "no matches" state offering to clear filters is shown, distinct from the "no branches exist yet" state.
7. **Given** the list request fails, **Then** a retry is offered and the operator remains signed in.
8. **Given** a branch identifier that does not exist, **When** its detail screen is opened, **Then** a not-found state renders and the operator remains signed in.
9. **Given** the tenant filter, **Then** its options come from the platform's dedicated tenant-option source rather than by paging the full tenant list.

---

### User Story 2 — Create and maintain a branch (Priority: P1)

A platform operator adds a branch by choosing its owning tenant, naming it in English and Arabic, and giving it a street address with latitude and longitude. They may also record a phone and an email.

The owning tenant is chosen **only at creation**. The edit form does not offer it, because the platform provides no way to move a branch to a different tenant — the edit screen therefore displays the owning tenant as read-only context.

Branch names must be unique **within their tenant, per locale**. Two different tenants may each have a "Downtown" branch; one tenant may not have two. When the platform rejects a duplicate, the message lands on the specific locale's name field.

An operator may delete a branch, always behind an explicit confirmation naming it.

**Why this priority**: Without create and edit, branches can only be managed outside the product. With Story 1 this is the minimum viable branch-management slice.

**Independent Test**: Create a branch under a chosen tenant with both locale names and coordinates, create a second with a duplicate name under a *different* tenant (must succeed), create a third with a duplicate name under the *same* tenant (must fail onto the name field), edit one, and delete one.

**Acceptance Scenarios**:

1. **Given** the create form, **When** the operator selects a tenant, supplies both locale names and a valid address with coordinates, **Then** the branch is created and they are returned to the list.
2. **Given** the create form, **Then** an owning-tenant selector is present and required.
3. **Given** the edit form, **Then** **no** owning-tenant selector is present and no owning tenant is submitted; the current tenant is shown as read-only context.
4. **Given** the create form, **When** the operator enters a branch name already used by another branch **of the same tenant** in that locale, **Then** the platform's duplicate message is shown on that locale's name field.
5. **Given** the create form, **When** the operator enters a name already used by a branch of a **different** tenant, **Then** the branch is created successfully.
6. **Given** either form, **When** a latitude outside −90..90 or a longitude outside −180..180 is entered, **Then** it is rejected before submission.
7. **Given** either form, **When** a phone that is not a leading plus sign followed by 10 to 15 digits is entered, **Then** it is rejected before submission.
8. **Given** either form with unsaved changes, **When** the operator navigates away, **Then** they are asked to confirm.
9. **Given** a branch, **When** the operator deletes it and confirms, **Then** it is removed and the list refreshes.
10. **Given** a create or update that succeeds, **When** the platform returns only a confirmation message, **Then** the operation is treated as successful without depending on a returned record.

---

### User Story 3 — See and manage a tenant's branches from the tenant (Priority: P2)

A platform operator viewing a tenant opens its **Branches** tab and sees only that tenant's branches, paged and filtered by the platform. From there they can add a branch already scoped to this tenant, without re-selecting it.

**Why this priority**: The cross-tenant list already makes branches reachable; this makes the common "what does *this* tenant have?" question answerable without leaving the tenant.

**Independent Test**: Open a tenant with several branches, confirm its tab lists only that tenant's branches, page through them, and use the tab's add action to create a branch pre-scoped to that tenant.

**Acceptance Scenarios**:

1. **Given** a tenant detail screen, **When** the operator opens the Branches tab, **Then** only that tenant's branches are listed, paged by the platform.
2. **Given** the Branches tab, **Then** no owning-tenant column is shown, because every row belongs to the tenant being viewed.
3. **Given** a tenant with no branches, **Then** an empty state offering to add the first branch is shown.
4. **Given** the tab's add action, **When** the create form opens, **Then** the owning tenant is pre-selected to the tenant being viewed.
5. **Given** an operator without permission to view branches, **Then** the Branches tab is not shown at all.

---

### User Story 4 — Set a tenant's trading hours (Priority: P2)

A platform operator opens a tenant's trading-hours editor and is presented with all seven days. Each day is marked open or closed; an open day carries one or more from/to time ranges, a closed day carries none. Saving submits the complete week, replacing whatever was recorded.

**The platform provides no way to read a tenant's current hours, so the editor cannot show them.** Before the operator enters anything, a prominent notice states that saving **replaces** the whole week and that anything not entered will be cleared.

**Why this priority**: Genuinely useful, but the missing read path caps its value and makes it destructive by default (**D-003**).

**Independent Test**: Open the editor for any tenant, confirm the warning appears before any data entry and that nothing is pre-filled, mark some days open with ranges and others closed, save, and confirm the platform accepts the full week.

**Acceptance Scenarios**:

1. **Given** the trading-hours editor, **When** it opens, **Then** all seven days are shown, none is pre-filled, and a prominent notice explains that saving replaces the entire week.
2. **Given** a day marked open, **When** no time range has been entered for it, **Then** saving is blocked and the day is flagged.
3. **Given** a day marked closed, **Then** any ranges entered for it are cleared and hidden.
4. **Given** a time range whose start is not earlier than its end, **Then** it is flagged before submission.
5. **Given** a valid week, **When** the operator saves, **Then** all seven days are submitted together, not only the changed ones.
6. **Given** the platform reports a failure against a specific day's range, **Then** it is attached to that day's range, not to the form as a whole.
7. **Given** unsaved changes, **When** the operator navigates away, **Then** they are asked to confirm.
8. **Given** the editor, **When** the operator saves, **Then** they must pass an explicit confirmation acknowledging the replacement.

---

### User Story 5 — Assign a tenant's owners (Priority: P2)

A platform operator opens a tenant's owners editor, sees the administrators belonging to that tenant, and selects which are owners. Saving replaces the tenant's entire owner set.

As with trading hours, no administrator arrives pre-selected because the platform reports neither the owner set nor an owner flag anywhere. The same prominent replace-not-amend notice appears before any selection is made.

**At least one owner must be selected.** The platform rejects an empty selection outright, so "remove all owners" is not an available operation and must not be presented as one.

**Why this priority**: Same value and same hazard as Story 4, with the additional constraint that the set can be replaced but never emptied.

**Independent Test**: Open the editor for a tenant with administrators, confirm nothing is pre-selected and the warning is shown, confirm saving is blocked with nothing selected, select two administrators, and save.

**Acceptance Scenarios**:

1. **Given** the owners editor, **When** it opens, **Then** the administrators listed are only those belonging to this tenant, none is pre-selected, and a prominent notice explains that saving replaces the entire owner set.
2. **Given** the owners editor, **When** no administrator is selected, **Then** saving is blocked before submission with a message that at least one owner is required.
3. **Given** a tenant with no administrators, **Then** saving is unavailable and the operator is told an administrator must exist for this tenant first.
4. **Given** a selection, **When** the operator saves and confirms, **Then** the platform is called and a confirmation is shown.
5. **Given** a successful save, **Then** the interface does **not** claim to display the resulting owner set, because it cannot read it back.
6. **Given** unsaved changes, **When** the operator navigates away, **Then** they are asked to confirm.

---

### User Story 6 — Export and import branches in bulk (Priority: P3)

A platform operator exports the branch list honouring the current filters. The export runs in the background, reports progress, and offers a download only once complete. A completed export expires; when it does, a re-run is offered rather than a dead link. The operator may also import branches from a spreadsheet, with a dry-run validation available first.

**Why this priority**: Efficiency tooling on top of an otherwise complete feature.

**Independent Test**: Apply a filter, export, watch it to completion, download. Run a dry-run validation and then a real import.

**Acceptance Scenarios**:

1. **Given** a filtered list, **When** an export is started, **Then** it carries the same filters.
2. **Given** a started export, **When** queued and then processing, **Then** progress is shown and no download is offered.
3. **Given** a completed export, **Then** the download works.
4. **Given** an expired export, **Then** a re-run is offered and no download link is shown.
5. **Given** a failed export, **Then** the failure is surfaced with a retry.
6. **Given** an export in progress, **When** the operator leaves the screen, **Then** progress reporting stops immediately.
7. **Given** an import file of unsupported type or above the platform's maximum size, **Then** the operator is told before any upload is attempted.
8. **Given** a dry-run validation, **When** it completes, **Then** its preview is presented, and an unexpected preview shape does not break the screen.

---

### User Story 7 — Permission-aware navigation and actions (Priority: P1)

An operator sees only what their grant covers. The Branches entry appears only when they may view branches. Create, edit, delete, export and import each appear only with the matching grant. The trading-hours and owners editors appear only with permission to edit tenants.

**Why this priority**: Inseparable from Stories 1–5.

**Independent Test**: Sign in view-only and confirm no mutating control is reachable; sign in fully privileged and confirm every control appears.

**Acceptance Scenarios**:

1. **Given** an operator who may not view branches, **Then** the Branches screens are unreachable and a direct visit is refused without ending the session.
2. **Given** a view-only operator, **Then** create, edit, delete, export and import controls are absent.
3. **Given** an operator who may not edit tenants, **Then** the trading-hours and owners editors are unreachable.
4. **Given** any operator, **When** the platform refuses an action on privilege grounds, **Then** it is shown as a message and the operator remains signed in.

---

### Edge Cases

- A branch's owning tenant has been deleted or is inactive — the row still shows its tenant; an inactive tenant is marked as such rather than hidden.
- Two tenants each have a branch with the same name — both are valid and both display, distinguished by their owning-tenant column.
- The operator edits a branch and tries to change its tenant — impossible by construction; no tenant control exists on the edit form.
- The by-tenant tab is opened for a tenant that has no branches — the "add the first branch" empty state appears, not the "no matches" state.
- Coordinates are entered at exactly −90/90 or −180/180 — accepted as inclusive bounds.
- A branch is created with no phone and no email — accepted; both are optional.
- Every day is marked closed in the trading-hours editor — accepted; the tenant records no trading hours.
- The operator opens the owners editor for a tenant whose only administrator is already an owner — they must re-select that administrator, since nothing is pre-selected.
- The operator deselects everyone in the owners editor — blocked before submission; the platform would reject it.
- An export job started by a different operator is requested — reported as not found and presented as a not-found message, not a privilege refusal.
- Progress reporting exceeds its retry budget without a final state — a manual re-check is offered rather than polling forever.

## Requirements *(mandatory)*

### Functional Requirements

**Navigation and access**

- **FR-001**: A **Branches** entry MUST be added to the existing Tenancy navigation group, rendered only when the operator may view branches.
- **FR-002**: Branch screens MUST be governed by their own permissions: viewing for list, detail and the by-tenant view; creating for the create form; editing for the edit form; deleting for deletion; exporting for export; importing for import.
- **FR-003**: The trading-hours and owners editors MUST be governed by the same permission the platform uses to edit a tenant; no finer-grained gate that the platform does not enforce may be invented.
- **FR-004**: A direct visit to a screen the operator may not view MUST be refused without ending the session.
- **FR-005**: Permission gating MUST be treated and described as presentation only.
- **FR-006**: Each screen MUST be loaded only when first visited rather than as part of the application's initial load.

**Branch list**

- **FR-007**: The list MUST retrieve exactly one page at a time from the platform.
- **FR-008**: The list MUST offer exactly the filters the platform actually applies — free-text search and owning tenant — and MUST NOT offer, parse from the page address, or send any other filter. In particular it MUST NOT offer a created-by, updated-by or creation-date-range filter: the platform accepts those three but applies none of them, so a control bound to any of them would silently return unfiltered results (see **B-004**).
- **FR-009**: All active filters and the current page MUST be held in the page address.
- **FR-010**: Changing any filter MUST reset the view to the first page.
- **FR-011**: Empty filter values MUST be omitted from the request.
- **FR-012**: **Every row of the cross-tenant list MUST display its owning tenant**, with enough identity to be unambiguous.
- **FR-013**: The owning-tenant filter MUST be populated from the platform's dedicated tenant-option source, not by paging the full tenant list.
- **FR-014**: No list column may be presented as sortable, because the platform accepts no sort instruction.
- **FR-015**: The list MUST present, per branch: name, owning tenant, and address summary. It MUST NOT present phone, email or timestamps as columns, because the platform does not return them for this resource (see **B-001**).
- **FR-016**: List results MUST NOT be retained across navigations and MUST be re-fetched after any change to a branch.

**Branch detail**

- **FR-017**: The detail screen MUST present the branch's name, its full address including coordinates, its owning tenant, and audit attribution where supplied.
- **FR-018**: The detail screen MUST NOT present phone, email, or created/updated timestamps, because the platform does not return them for this resource (see **B-001**).
- **FR-019**: The detail screen MUST offer entry points to the edit form and deletion, each subject to its permission.

**Branch create and edit**

- **FR-020**: The create form MUST capture owning tenant, a name per supported locale, and an address comprising a street address, a latitude and a longitude; it MUST optionally capture a phone and an email.
- **FR-021**: The create form's owning-tenant selector MUST be required, and MUST be pre-selected and fixed when the form is reached from a tenant's Branches tab.
- **FR-022**: The edit form MUST NOT present or submit an owning tenant, and MUST display the branch's current tenant as read-only context.
- **FR-023**: The interface MUST validate before submission that: a name is present for each supported locale and no longer than the platform's maximum; a street address is present and within the platform's maximum length; latitude is between −90 and 90 inclusive; longitude is between −180 and 180 inclusive; the phone, when supplied, matches the platform's international format of a leading plus sign followed by 10 to 15 digits; and the email, when supplied, is well-formed.
- **FR-024**: A duplicate-name refusal returned by the platform MUST be mapped onto the specific locale's name field.
- **FR-025**: Both forms MUST warn before navigation away from unsaved changes.
- **FR-026**: Deleting a branch MUST require an explicit confirmation naming the branch.
- **FR-027**: A successful create or update MUST be handled correctly even though the platform returns only a confirmation message.
- **FR-028**: The phone and email fields MUST carry a visible note that the platform does not return these values once saved, so the operator understands they cannot be reviewed afterwards (see **B-001**).

**By-tenant view**

- **FR-029**: A **Branches** tab MUST be added to the tenant detail screen, listing only that tenant's branches using the platform's dedicated by-tenant source, paged by the platform.
- **FR-030**: The tab MUST NOT display an owning-tenant column, since every row belongs to the tenant being viewed.
- **FR-031**: The tab MUST be rendered only when the operator may view branches.
- **FR-032**: The tab's add action MUST open the create form with the owning tenant pre-selected and fixed.

**Trading hours**

- **FR-033**: The editor MUST present all seven days on every visit, with no day pre-filled, and MUST display a prominent notice — before any data entry — that saving replaces the entire week.
- **FR-034**: Day names MUST come from the application's own translation layer rather than any platform-supplied label.
- **FR-035**: A day marked open MUST require at least one time range; a day marked closed MUST clear and hide its ranges. This MUST be enforced client-side, because the platform's own conditional check does not fire (see **B-002**).
- **FR-036**: Time ranges MUST be captured and submitted as 24-hour hour-and-minute values without seconds.
- **FR-037**: The interface MUST reject a range whose start is not earlier than its end before submission, because the platform does not check this.
- **FR-038**: Saving MUST submit all seven days together.
- **FR-039**: Failures reported against a specific day or range MUST be attached to that day or range.
- **FR-040**: Saving MUST require an explicit confirmation acknowledging that the whole week is being replaced.

**Owners**

- **FR-041**: The editor MUST source its candidate administrators only from the administrators belonging to the tenant being edited.
- **FR-042**: No administrator may be shown as pre-selected, and the interface MUST NOT fabricate a selection.
- **FR-043**: The editor MUST display a prominent notice — before any selection — that saving replaces the entire owner set.
- **FR-044**: At least one administrator MUST be selected; an empty selection MUST be blocked before submission with an explanatory message, and "remove all owners" MUST NOT be offered as an operation (see **B-003**).
- **FR-045**: When the tenant has no administrators, saving MUST be unavailable with an explanatory message.
- **FR-046**: A successful save MUST NOT be presented as confirmation of the resulting owner set, nor that the selected administrators belong to this tenant — the platform validates their existence without checking their tenant.
- **FR-047**: Saving MUST require an explicit confirmation acknowledging that the whole owner set is being replaced.

**Export and import**

- **FR-048**: Branch export MUST be initiated as a background job carrying the list's current filters, MUST report progress by polling, and MUST offer the download only once complete.
- **FR-049**: Job status MUST be interpreted as the platform's status name rather than a numeric code, handling queued, processing, completed, failed and expired distinctly.
- **FR-050**: An expired export MUST offer a re-run and no download link; a failed export MUST surface the failure with a retry.
- **FR-051**: Progress reporting MUST stop on any final state, MUST stop immediately when the operator leaves the screen, and MUST have a declared retry budget after which a manual re-check is offered.
- **FR-052**: Import MUST accept only the spreadsheet types the platform accepts, MUST enforce the platform's maximum file size before upload, and MUST allow the optional chunk-size and override options within the platform's accepted ranges.
- **FR-053**: A dry-run import validation MUST be offered as a separate action that starts a preview job, reports progress, and presents the resulting preview defensively.

**Design fidelity**

- **FR-054**: Every screen, control and state MUST be composed from the application's established design system as ported from the reference template. No screen may introduce a second visual language or a control designed from scratch.
- **FR-055**: Where no existing control matches a need — specifically the seven-day trading-hours repeater, the owners multi-select, and the map-coordinate input — it MUST be assembled from existing primitives of the same design system.
- **FR-056**: Every screen MUST be verified in light appearance, dark appearance, and both reading directions, at narrow and wide widths, with narrow-width lists rendering as stacked cards consistently with existing list screens.

**Cross-cutting behaviour**

- **FR-057**: Every list and detail screen MUST implement distinct loading, empty, filtered-empty, error-with-retry, and not-found states.
- **FR-058**: A refusal on privilege grounds MUST be surfaced as a message and MUST NOT end the session.
- **FR-059**: A request for a record that does not exist MUST render a not-found state and MUST NOT end the session.
- **FR-060**: A rate-limited request MUST be surfaced as a cooldown with a retry affordance.
- **FR-061**: Every destructive or irreversible action — branch deletion, a full trading-hours replacement, and a full owner-set replacement — MUST be behind an explicit confirmation.
- **FR-062**: Every user-visible string MUST come from the translation layer with both English and Arabic copy present.
- **FR-063**: No request originating from this feature may carry a tenant-identifying header. The owning tenant MUST be carried as an ordinary field or filter value, and MUST come from a typed route parameter or an explicit selection — never inferred from a display label or mutable UI state.
- **FR-064**: Every poll, timer and subscription introduced by this feature MUST have explicit teardown.

### Key Entities

- **Tenant Branch**: A physical location belonging to exactly one tenant. Carries a translatable name and slug, an owning tenant fixed at creation, a required address with coordinates, an optional phone and email that the platform accepts but never returns, and audit attribution.
- **Branch Address**: The location of a branch — street address, latitude and longitude, all required. The platform additionally reports an address type, label, city, state, country and postal code that it provides no way to set from this surface; these are display-only where present.
- **Trading Week**: A tenant's opening schedule as all seven days, each closed or open with one or more start/end ranges. Written as a complete set; cannot be read back.
- **Tenant Owner**: An administrator of a tenant additionally designated its owner. The owner set is written as a complete, non-empty replacement; cannot be read back.
- **Export/Import Job**: A background unit of work identified by a job reference, progressing through queued, processing, then completed, failed or expired. Visible only to the operator who started it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of rows in the cross-tenant branch list display their owning tenant; zero rows leave a branch's scope ambiguous.
- **SC-002**: An operator can locate a specific tenant's branches, either by filtering the cross-tenant list or via the tenant's Branches tab, in under 30 seconds.
- **SC-003**: An operator can create a branch under a chosen tenant, end to end, in under 2 minutes without consulting documentation.
- **SC-004**: 100% of the filters the platform accepts for the branch list are available, and 100% of active filters survive a page reload.
- **SC-005**: 100% of field-level validation failures returned by the platform are displayed against the correct field, including locale-scoped name duplicates.
- **SC-006**: 100% of privilege refusals, not-found responses and rate-limit responses leave the operator signed in.
- **SC-007**: An operator holding only view permissions is presented with zero controls that would fail on activation.
- **SC-008**: 100% of operators reaching the trading-hours or owners editor are shown the replace-not-amend notice before entering any data, and zero of those screens display a pre-filled state the platform did not supply.
- **SC-009**: Zero owner-set submissions are sent with an empty selection.
- **SC-010**: Every list and detail screen demonstrably renders all five of its defined states.
- **SC-011**: Every user-visible string is available in both English and Arabic, with zero untranslated identifiers rendered.
- **SC-012**: Every screen passes visual verification in light appearance, dark appearance and right-to-left direction, at narrow and wide widths.
- **SC-013**: An export job's progress reporting stops within one reporting interval of reaching a final state or of the operator leaving the screen.
- **SC-014**: Every list request retrieves exactly one page; zero screens retrieve a full collection to page locally.
- **SC-015**: Zero requests originating from this feature carry a tenant-identifying header.
- **SC-016**: The branch list, branch form, branch detail, the by-tenant tab, the trading-hours editor and the owners editor each have automated coverage of their loading, empty, error, permission-gated and validation-failure behaviour, and the branch data service has automated coverage asserting every address and verb against the platform's route definitions.

## Assumptions

- **A-001 — Sorting is not offered.** The platform's branch list accepts filters and a page size only; ordering is fixed.
- **A-002 — Page size.** The platform defaults to 10 records per page and accepts a caller-supplied size, held in the page address alongside the filters.
- **A-003 — Supported locales.** Exactly English and Arabic, consistent with the rest of the application.
- **A-004 — The owning tenant is fixed at creation.** The platform's branch update rules contain no owning-tenant rule, so a branch cannot be moved between tenants from this surface.
- **A-005 — Branch name uniqueness is scoped per tenant and per locale.** Enforced by the platform as a bespoke check rather than a database constraint; the interface surfaces its message rather than reproducing the rule.
- **A-006 — Address sub-fields beyond street/latitude/longitude are read-only.** The platform reports type, label, city, state, country and postal code but accepts none of them on create or update from this surface.
- **A-007 — Existing foundation is reused.** Session handling, permission gating, validation-error mapping, confirmation dialogs, the typed-name confirm, the paginated-list machinery, background-job machinery, the tenant option source built in feature 003, the application shell and the translation layer already exist and are reused rather than rebuilt.
- **A-008 — Design source.** The reference admin template already adopted by this application is the only visual source; where it has no equivalent, screens are composed from its primitives.
- **A-009 — Job visibility and lifetime.** Export and import-preview jobs are scoped to the operator who started them; another operator's job is reported as not found. A completed export remains downloadable for the platform's declared retention window.
- **A-010 — Trading-hours and owners editors are reached from the tenant detail screen.** Whether each is a routed screen or a dialog is a presentation decision left to planning; both are gated identically and both carry the unsaved-changes warning.
- **A-011 — Owner candidates come from the tenant's own administrators.** Sourced via the platform's by-tenant administrator listing.

## Verified Contract Constraints

These were established by reading the platform's source. They constrain the requirements above and MUST NOT be re-litigated during planning.

- **B-001 — Branch phone, email and timestamps are never returned.** The platform's branch queries select only the identifier and the owning-tenant reference, for **both** the list **and** the detail view, while its representations still emit `phone`, `email`, `created_at` and `updated_at`. All four are therefore empty on every branch, everywhere. The forms still accept a phone and an email, so an operator can *set* values they can never *see*. FR-015, FR-018 and FR-028 are the consequence. Recorded as **OPEN-6**.
- **B-002 — The platform's "slots required when open" check does not fire.** Its conditional compares the open flag against a boolean while validating it as a 0/1 integer, so the two never match and slots are never actually required server-side. FR-035 makes this a client-side obligation.
- **B-004 — Three of the branch list's five accepted filters do nothing.** *(added 2026-08-21 by plan research finding R-111)* The branch list controller accepts `search`, `tenantId`, `createdBetween`, `createdBy` and `updatedBy`, but the branch filter class implements only the first two. The platform's filter mechanism ignores any key with no matching method, so the other three are accepted and silently discarded — a filtered request returns the unfiltered collection. FR-008 is the consequence. Recorded as **OPEN-14**.
- **B-003 — The owner set cannot be emptied.** The platform requires a non-empty owner list, so clearing all owners is impossible. This reverses the assumption carried in feature 003 that an empty selection was a valid "remove all owners" operation. FR-044 is the consequence.

## Resolved Decisions

- **D-003 — Trading hours and owners are built despite the missing read path.** *(resolved 2026-08-21)* Feature 003 deferred both as **D-001** because the platform accepts writes but exposes no read path, making each editor a blind overwrite. That gap was re-verified on 2026-08-21 and is **unchanged**: the tenant detail controller eager-loads nothing, and no administrator record carries an owner flag. **The product owner directed that both be built now**, accepting the hazard. It is mitigated — not removed — by three requirements: a prominent replace-not-amend notice before any data entry (FR-033, FR-043), an explicit confirmation on save (FR-040, FR-047), and a prohibition on displaying any state the platform did not supply (FR-042). The backend follow-up from **D-001** remains open and is restated as **OPEN-7**.

## Open Items

- **OPEN-6 — Branches return no contact details or timestamps.** The platform's branch queries select only two columns for both list and detail while advertising four more fields. The most damaging consequence is that a phone and email can be saved and never reviewed. Recommend selecting the remaining columns, or removing them from the representation so the contract stops advertising fields it never fills. Non-blocking; FR-015, FR-018 and FR-028 ship around it.
- **OPEN-7 — No read path for trading hours or owners.** Carried forward from **D-001**. Recommended remediation: load the tenant's trading hours and owners on the tenant detail response, and add an owner flag to the administrator record. Until then, both editors remain blind overwrites by explicit decision (**D-003**).
- **OPEN-14 — Three branch list filters are accepted but never applied.** The controller passes `createdBetween`, `createdBy` and `updatedBy` to a filter class that implements none of them (**B-004**). Recommend implementing them — a creation-date-range filter already exists on two other resources and can be copied — or removing them from the accepted set so the contract stops advertising filters that do nothing. Non-blocking; the interface ships the two that work.
- **OPEN-8 — The platform's slots-required check is inert.** Its conditional compares against a boolean while the field is validated as a 0/1 integer (**B-002**). The interface enforces the rule client-side regardless, but the platform will accept an open day with no slots from any other caller. Recommend correcting the comparison.
