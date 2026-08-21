# Feature Specification: Tenant Administration — Roles & Tenant Admins

**Feature Branch**: `005-tenant-administration`

**Created**: 2026-08-21

**Status**: Draft

**Input**: User description: "Implement the Tenant-Admin feature for the Platform Admin dashboard (admin-api guard): tenant roles with their permission catalogue, and tenant administrators — cross-tenant lists with owning-tenant columns, detail, create, edit, delete, deactivate, restore, by-tenant scoped views, and bulk tooling. Contract from `Modules/TenantAdmin` route files, controllers, resources and form requests. ALL UI ported from the Tagus template and the already-built shared blocks."

## Context

This feature is the tenant-side mirror of feature 002 (platform Roles & Admins), and it clones that blueprint. The difference that shapes every screen: **platform roles and admins are global, tenant roles and tenant admins belong to a tenant.** Both lists span every tenant, so both must make each row's owning tenant unambiguous, and the two resources are correlated — a tenant admin's role must belong to the same tenant as the admin.

It depends on feature 003 for the tenant option source and on feature 004's cross-tenant list pattern.

## User Scenarios & Testing *(mandatory)*

### User Story 1 — Manage tenant roles (Priority: P1)

A platform operator opens **Tenant Administration → Tenant Roles** and sees the staff roles defined across all tenants. Each role shows its name, its description, whether it grants everything or a chosen subset, and how many tenant administrators hold it.

Creating a role means choosing its owning tenant, naming and describing it in English and Arabic, and then either granting **all** permissions or picking a custom subset from the tenant permission catalogue, presented grouped by area with readable labels.

The owning tenant is chosen **only at creation** — the edit form does not offer it, because the platform provides no way to move a role between tenants.

**Why this priority**: A tenant administrator cannot be created without a role to assign, so roles must exist first. This story is the prerequisite for Story 2.

**Independent Test**: Create a role under a chosen tenant granting a custom subset, edit it to grant everything, view it, and delete an unused one. Delivers value with the tenant-admins screens absent.

**Acceptance Scenarios**:

1. **Given** an operator permitted to view tenant roles, **When** they open the list, **Then** they see one server-supplied page of roles with name, description, grant type and the count of administrators holding each.
2. **Given** the create form, **Then** an owning-tenant selector is present and required.
3. **Given** the edit form, **Then** **no** owning-tenant selector is present and none is submitted.
4. **Given** the create form, **When** the operator selects "grant everything", **Then** the permission picker is hidden and no permission selection is required.
5. **Given** the create form, **When** the operator selects "custom", **Then** a permission selection is required before the form can be submitted.
6. **Given** the permission picker, **Then** permissions are grouped by area with readable labels and are never assembled or parsed by the interface.
7. **Given** a role name already used in the same locale **by any tenant**, **When** the operator submits, **Then** the platform's uniqueness message is shown on that locale's name field (see **C-004**).
8. **Given** a role held by administrators, **When** the operator deletes it, **Then** they are warned and must confirm.
9. **Given** the roles list with no tenant selected, **Then** a "choose a tenant" prompt is shown and no rows are rendered.
10. **Given** the roles list with a tenant selected, **Then** that tenant is named prominently in the screen header, only its roles are listed, and the selection appears in the page address (see **C-007**).

---

### User Story 2 — Browse tenant administrators across every tenant (Priority: P1)

A platform operator opens **Tenant Administration → Tenant Admins** and sees the staff of every tenant. **Every row shows its owning tenant**, along with the person's avatar or initials, name, email, role, active state and blocked state.

The operator narrows the list by free-text search, owning tenant, role, active state, blocked state, and whether the account was self-deleted. Every filter is held in the page address.

Opening a tenant administrator shows their full profile — including the phone, username, address and sign-in history that the list does not carry.

**Why this priority**: The cross-tenant staff list is the feature's centre of gravity and is valuable even before any of it can be edited.

**Independent Test**: Browse the list, apply each filter individually and together, reload to confirm persistence, page, and open a detail screen.

**Acceptance Scenarios**:

1. **Given** an operator permitted to view tenant admins, **When** they open the list, **Then** they see one server-supplied page, and **every row displays its owning tenant**.
2. **Given** the list, **When** the operator filters by owning tenant and by role together, **Then** both are applied by the platform and both appear in the page address.
3. **Given** the role filter, **Then** its options are scoped to the tenant currently filtered on; when no tenant is filtered, roles across all tenants are offered, each labelled with its tenant.
4. **Given** a filtered list, **When** the operator reloads, **Then** the same filters apply.
5. **Given** any filter change, **Then** the view returns to the first page.
6. **Given** a filter combination matching nothing, **Then** a "no matches" state offering to clear filters is shown, distinct from the "none exist yet" state.
7. **Given** the list, **Then** phone, username, sign-in history and timestamps are **not** shown as columns, because the platform does not return them for the list (see **C-001**).
8. **Given** a tenant administrator's detail screen, **Then** phone, username, address, verification state and sign-in history **are** shown, because the platform returns them there.
9. **Given** an identifier that does not exist, **Then** a not-found state renders and the operator remains signed in.

---

### User Story 3 — Create and maintain a tenant administrator (Priority: P1)

A platform operator adds a tenant administrator by first choosing the owning tenant, then choosing a role **from that tenant's roles only**. Changing the tenant clears and re-scopes the role choice, because a role from another tenant would be rejected.

They supply name, email, phone and a password meeting the platform's policy, and may optionally add a username, birth date, avatar, address, and the initial active and blocked states.

Email, phone and username must be unique **within the chosen tenant** — two different tenants may each have an administrator with the same email address.

On edit, the same fields are offered, the password becomes optional, and the tenant and role remain editable together under the same correlation rule.

**Why this priority**: Without create and edit, tenant staff can only be managed outside the product.

**Independent Test**: Create an administrator under tenant A with one of tenant A's roles; confirm tenant B's roles are never offered while tenant A is chosen; create a second administrator under tenant B reusing the first's email (must succeed); trigger a same-tenant duplicate (must fail onto the email field).

**Acceptance Scenarios**:

1. **Given** the create form, **When** no tenant is chosen yet, **Then** the role selector is disabled or empty and explains that a tenant must be chosen first.
2. **Given** a chosen tenant, **Then** the role selector offers only that tenant's roles.
3. **Given** a chosen tenant and role, **When** the operator changes the tenant, **Then** the role selection is cleared and re-scoped to the new tenant.
4. **Given** the create form, **When** the operator submits an email already used by an administrator **of the same tenant**, **Then** the platform's uniqueness message appears on the email field.
5. **Given** the create form, **When** the operator submits an email already used by an administrator **of a different tenant**, **Then** the administrator is created successfully.
6. **Given** the create form, **Then** the password is required and must satisfy the platform's policy — at least 8 characters with a lowercase letter, an uppercase letter, a digit and a non-alphanumeric character — and must match its confirmation.
7. **Given** the edit form, **Then** the password is optional and the policy applies only when one is supplied.
8. **Given** either form, **When** a phone that is not a leading plus sign followed by 10 to 15 digits is entered, **Then** it is rejected before submission.
9. **Given** either form, **When** a birth date that is not before today is entered, **Then** it is rejected before submission.
10. **Given** either form, **When** an avatar exceeding the platform's maximum size or of an unsupported type is chosen, **Then** the operator is told before any upload is attempted.
11. **Given** the optional address, **When** any address field is filled, **Then** the street address becomes required.
12. **Given** either form with unsaved changes, **When** the operator navigates away, **Then** they are asked to confirm.
13. **Given** a successful create or update, **When** the platform returns only a confirmation message, **Then** the operation is treated as successful.

---

### User Story 4 — Deactivate, restore and delete a tenant administrator (Priority: P2)

A platform operator can deactivate a tenant administrator, restore an account the person deleted themselves, and delete an administrator outright. Each is a separate, individually permissioned action behind its own confirmation.

**Why this priority**: Lifecycle management is routine but the screens are usable without it.

**Independent Test**: Deactivate an administrator and confirm the change is reflected; restore a self-deleted account; delete one behind a confirmation.

**Acceptance Scenarios**:

1. **Given** an active tenant administrator, **When** the operator deactivates them and confirms, **Then** the change is applied and reflected wherever their state is shown.
2. **Given** an administrator who deleted their own account, **When** the operator restores it and confirms, **Then** the account is restored.
3. **Given** an administrator who did not delete their own account, **Then** the restore action is not offered.
4. **Given** deletion, **Then** an explicit confirmation naming the administrator is required.
5. **Given** the platform refuses any of these, **Then** the refusal is surfaced as a message and the displayed state is unchanged.
6. **Given** an operator holding only the edit permission, **Then** the restore action is available but deactivate and delete are not, because the platform governs those two by the delete permission (see **C-008**).

---

### User Story 5 — See a tenant's staff and roles from the tenant (Priority: P2)

A platform operator viewing a tenant opens its **Admins** tab and sees only that tenant's administrators, paged by the platform. From there they can add an administrator already scoped to this tenant, with the role selector pre-scoped too.

**Why this priority**: Answers the common "who runs this tenant?" question without leaving the tenant.

**Independent Test**: Open a tenant with several administrators, confirm the tab lists only its own, page through them, and use the tab's add action to create one pre-scoped to that tenant.

**Acceptance Scenarios**:

1. **Given** a tenant detail screen, **When** the operator opens the Admins tab, **Then** only that tenant's administrators are listed, paged by the platform.
2. **Given** the Admins tab, **Then** no owning-tenant column is shown.
3. **Given** a tenant with no administrators, **Then** an empty state offering to add the first is shown.
4. **Given** the tab's add action, **Then** the create form opens with the owning tenant pre-selected and fixed, and the role selector already scoped to it.
5. **Given** an operator without permission to view tenant admins, **Then** the tab is not shown.

---

### User Story 6 — Permission-aware navigation and actions (Priority: P1)

An operator sees only what their grant covers. A **Tenant Administration** group appears only when they may view at least one of its screens, and each action appears only with its matching grant.

**Why this priority**: Inseparable from Stories 1–4.

**Independent Test**: Sign in view-only and confirm no mutating control is reachable; sign in fully privileged and confirm every control appears.

**Acceptance Scenarios**:

1. **Given** an operator who may view neither tenant roles nor tenant admins, **Then** the Tenant Administration group is absent and direct visits are refused without ending the session.
2. **Given** a view-only operator, **Then** create, edit, delete, deactivate and restore controls are absent.
3. **Given** an operator who may view tenant admins but not tenant roles, **Then** the Tenant Admins screens are reachable and the Tenant Roles screens are not — but the role **selector** on the admin form still works, because the platform gates the permission catalogue on authentication alone (see **C-009**).
4. **Given** any operator, **When** the platform refuses an action on privilege grounds, **Then** it is shown as a message and the operator remains signed in.

---

### User Story 7 — Export and import tenant administrators — **DEFERRED, out of scope for this feature**

A platform operator would export the tenant-administrator list and import administrators from a spreadsheet.

**Deferred because**: the platform accepts an export request and returns a job reference, but exposes **no** route to check that job's status and **no** route to download its result (**D-004**). The import dry-run has the same gap — a validation can be started but its outcome can never be retrieved. Tenants and Tenant Branches both expose the full status-and-download set; tenant administrators do not. An export the operator can start but never collect delivers no value and misrepresents what the product can do. This story is withheld until the platform exposes the missing routes.

---

### Edge Cases

- The operator changes the tenant on a half-filled administrator form — the role selection clears rather than silently becoming invalid.
- The chosen tenant has no roles yet — the role selector is empty and directs the operator to create a role for that tenant first.
- Two tenants each have an administrator with the same email — both are valid and both display, distinguished by their owning-tenant column.
- Two tenants both want a role named "Manager" — the platform refuses the second, because role names are unique per locale **globally** rather than per tenant (**C-004**). The refusal is surfaced as-is.
- A role is deleted while administrators still hold it — the operator is warned; the platform's response governs the outcome.
- An administrator's owning tenant is inactive — the row still shows the tenant, marked inactive.
- The operator opens the restore action for an account that was not self-deleted — the action is not offered at all.
- An operator holds the edit permission but not the delete permission — restore is available, deactivate is not, which reads as inconsistent but matches the platform (**C-008**).
- The list is filtered by role without a tenant filter — role options span all tenants and each is labelled with its tenant to stay unambiguous.
- A tenant administrator has no avatar — an initials placeholder is shown.

## Requirements *(mandatory)*

### Functional Requirements

**Navigation and access**

- **FR-001**: A **Tenant Administration** navigation group MUST contain **Tenant Roles** and **Tenant Admins** entries, rendered only when the operator may view the corresponding screen.
- **FR-002**: Each screen MUST be governed by its own permission: viewing, creating, editing and deleting for each of tenant roles and tenant admins. No export or import permission is used, because neither action is in scope (**D-004**).
- **FR-003**: Deactivating a tenant administrator MUST be gated by the platform's **delete** permission and restoring one by its **edit** permission, matching the platform exactly; no more intuitive mapping may be invented (see **C-008**).
- **FR-004**: A direct visit to a screen the operator may not view MUST be refused without ending the session.
- **FR-005**: Permission gating MUST be treated and described as presentation only.
- **FR-006**: Each screen MUST be loaded only when first visited.

**Tenant roles**

- **FR-007**: The roles list MUST retrieve exactly one page at a time and MUST offer exactly the filters the platform accepts, including an owning-tenant filter.
- **FR-008**: The roles list MUST make each role's owning tenant unambiguous. Because a role's owning tenant is unknowable from any role response (**C-007**), this MUST be achieved by requiring the operator to select a tenant before any rows are rendered, and by naming that tenant prominently in the screen header — so every row provably belongs to the selected tenant. Until a tenant is selected the screen MUST show a "choose a tenant" prompt rather than an empty table. The selection MUST live in the page address so the view is shareable and survives reload.
- **FR-009**: The roles list MUST present name, description, grant type and the count of administrators holding the role.
- **FR-010**: The create form MUST capture an owning tenant, a name and optional description per supported locale, a grant type, and — when the grant type is custom — a permission selection.
- **FR-011**: The edit form MUST NOT present or submit an owning tenant.
- **FR-012**: Grant type MUST be submitted in the platform's write form and rendered from the platform's read form, which differ; neither may be hard-coded (see **C-005**).
- **FR-013**: When the grant type is "everything", the permission picker MUST be hidden and no selection submitted. When it is "custom", a selection MUST be required before submission.
- **FR-014**: Permissions MUST be presented grouped by area with labels supplied by the platform, and MUST never be parsed, constructed or string-matched by the interface.
- **FR-015**: The permission catalogue MAY be cached for the session; role and administrator lists MUST NOT be cached and MUST be re-fetched after any mutation.
- **FR-016**: A duplicate role-name refusal MUST be mapped onto the specific locale's name field.
- **FR-017**: Deleting a role MUST require an explicit confirmation that states how many administrators currently hold it.
- **FR-018**: The roles screens MUST NOT offer an export action, because the platform provides none for roles.
- **FR-018a**: The tenant-administrator screens MUST NOT offer an export or import action either, and MUST NOT invoke the platform's export or import actions, for the reason recorded in **D-004**. Stating the exclusion in the negative makes it testable so the controls cannot reappear by accident.

**Tenant administrators — list and detail**

- **FR-019**: The list MUST retrieve exactly one page at a time and MUST offer exactly the filters the platform accepts — free-text search, owning tenant, role, active state, blocked state, and self-deleted state — and no others.
- **FR-020**: All active filters and the current page MUST be held in the page address; changing any filter MUST reset to the first page; empty values MUST be omitted from the request.
- **FR-021**: **Every row of the administrator list MUST display its owning tenant by name.** The platform supplies only a tenant identifier on these rows, so the name MUST be resolved from a session-cached tenant lookup shared across the screen — never by a request per row (**SC-011**).
- **FR-022**: The role filter's options MUST be scoped to the tenant currently filtered on; with no tenant filter active, options MUST span all tenants and each MUST be labelled with its owning tenant.
- **FR-023**: The list MUST present avatar-or-initials, name, email, role, owning tenant, active state and blocked state. It MUST NOT present phone, username, sign-in history or timestamps as columns, because the platform does not return them for the list (see **C-001**).
- **FR-024**: The detail screen MUST present the full record the platform returns there, including phone, username, address, verification state and sign-in history.
- **FR-025**: Sorting MUST be offered on exactly the three columns the platform sorts by — the record's identifier, its creation date and its last-update date — carried in the page address alongside the filters, defaulting to newest-first. No other column header may be presented as sortable (**A-001**).
- **FR-026**: Active and blocked states MUST be submitted in the platform's numeric boolean form and rendered as readable status indicators.

**Tenant administrators — create and edit**

- **FR-027**: Both forms MUST capture an owning tenant and a role, and MUST enforce that the role offered belongs to the chosen tenant; changing the tenant MUST clear the role selection.
- **FR-028**: When no tenant is chosen, the role selector MUST be unavailable with an explanatory message; when the chosen tenant has no roles, it MUST be empty with a message directing the operator to create one.
- **FR-029**: The role options MUST come from a tenant-scoped source. The platform's unpaginated role listing accepts no tenant filter, so the scoped source MUST be the paginated role listing filtered by tenant (see **C-002**).
- **FR-030**: Both forms MUST capture name, email, phone and, optionally, username, birth date, avatar, active state, blocked state and an address.
- **FR-031**: The create form MUST require a password with confirmation; the edit form MUST make it optional and apply the policy only when supplied.
- **FR-032**: The interface MUST validate before submission that: name is present and between 3 and 256 characters; email is present and well-formed; phone is present and matches a leading plus sign followed by 10 to 15 digits; username, when supplied, is between 3 and 256 characters; birth date, when supplied, is before today; a role and a tenant are selected; and the password, when required or supplied, is at least 8 characters containing a lowercase letter, an uppercase letter, a digit and a non-alphanumeric character, and matches its confirmation.
- **FR-033**: Uniqueness refusals for email, phone and username MUST be mapped onto their fields, and the interface MUST NOT reproduce the platform's tenant-scoped uniqueness rule as client-side logic (see **C-003**).
- **FR-034**: When any address field is supplied, the street address MUST become required; latitude MUST be between −90 and 90 and longitude between −180 and 180 when supplied.
- **FR-035**: The avatar MUST be restricted before upload to the image types the platform accepts and to the platform's maximum size **for this resource**, interpreted in the platform's own units.
- **FR-036**: When an avatar is chosen, the submission MUST be sent in a form the platform can parse as a file upload; otherwise a plain submission is acceptable.
- **FR-037**: Both forms MUST warn before navigation away from unsaved changes.
- **FR-038**: A successful create or update MUST be handled correctly even though the platform returns only a confirmation message.

**Lifecycle actions**

- **FR-039**: Deactivate, restore and delete MUST each be offered as separate actions, each behind its own confirmation and its own permission.
- **FR-040**: The restore action MUST be offered only for an account the person deleted themselves.
- **FR-041**: A refused lifecycle action MUST retain the previously displayed state and surface the platform's message.

**By-tenant view**

- **FR-042**: An **Admins** tab MUST be added to the tenant detail screen, listing only that tenant's administrators using the platform's dedicated by-tenant source, paged by the platform.
- **FR-043**: The tab MUST NOT display an owning-tenant column.
- **FR-044**: The tab MUST be rendered only when the operator may view tenant admins.
- **FR-045**: The tab's add action MUST open the create form with the owning tenant pre-selected and fixed and the role selector already scoped to it.

**Design fidelity**

- **FR-046**: Every screen, control and state MUST be composed from the application's established design system as ported from the reference template, reusing the permission picker, avatar input, password field and status indicators already built for the platform Roles & Admins feature. No second visual language may be introduced.
- **FR-047**: Every screen MUST be verified in light appearance, dark appearance, and both reading directions, at narrow and wide widths, with narrow-width lists rendering as stacked cards.

**Cross-cutting behaviour**

- **FR-048**: Every list and detail screen MUST implement distinct loading, empty, filtered-empty, error-with-retry, and not-found states.
- **FR-049**: A refusal on privilege grounds MUST be surfaced as a message and MUST NOT end the session.
- **FR-050**: A request for a record that does not exist MUST render a not-found state and MUST NOT end the session.
- **FR-051**: A rate-limited request MUST be surfaced as a cooldown with a retry affordance.
- **FR-052**: Every destructive action MUST be behind an explicit confirmation.
- **FR-053**: Every user-visible string MUST come from the translation layer with both English and Arabic copy present.
- **FR-054**: No request originating from this feature may carry a tenant-identifying header. The owning tenant MUST be carried as an ordinary field or filter value and MUST come from a typed route parameter or an explicit selection — never inferred from a display label or mutable UI state.
- **FR-055**: Every poll, timer and subscription introduced by this feature MUST have explicit teardown.

### Key Entities

- **Tenant Role**: A named, translatable grant of tenant-side permissions, belonging to exactly one tenant, fixed at creation. Carries a name and description per locale, a grant type (everything, or a custom set), the granted permission identifiers when custom, and a count of tenant administrators holding it. Its name must be unique per locale across all tenants.
- **Tenant Permission**: An opaque identifier for one tenant-side capability, presented grouped by area with a platform-supplied label. Never parsed or constructed by the interface.
- **Tenant Administrator**: A person who operates a single tenant's storefront. Belongs to exactly one tenant and holds exactly one role belonging to that same tenant. Carries name, email, phone, optional username, optional birth date, optional avatar, optional address, an active state, a blocked state, verification state, self-deletion state, and sign-in history. Email, phone and username are unique within their tenant, not globally.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of rows in the cross-tenant role and administrator lists display their owning tenant; zero rows leave a record's scope ambiguous.
- **SC-002**: Zero administrator submissions carry a role belonging to a tenant other than the one selected.
- **SC-003**: An operator can create a tenant role and then a tenant administrator holding it, end to end, in under 3 minutes without consulting documentation.
- **SC-004**: 100% of the filters the platform accepts for each list are available, and 100% of active filters survive a page reload.
- **SC-005**: 100% of field-level validation failures returned by the platform are displayed against the correct field, including locale-scoped role names and tenant-scoped uniqueness refusals.
- **SC-006**: 100% of privilege refusals, not-found responses and rate-limit responses leave the operator signed in.
- **SC-007**: An operator holding only view permissions is presented with zero controls that would fail on activation.
- **SC-008**: Every list and detail screen demonstrably renders all five of its defined states.
- **SC-009**: Every user-visible string is available in both English and Arabic, with zero untranslated identifiers rendered.
- **SC-010**: Every screen passes visual verification in light appearance, dark appearance and right-to-left direction, at narrow and wide widths.
- **SC-011**: Every list request retrieves exactly one page; zero screens retrieve a full collection to page locally, and zero screens issue a request per row to resolve a record's owning tenant.
- **SC-012**: Zero requests originating from this feature carry a tenant-identifying header.
- **SC-014**: Zero screens in this feature present an export or import control for tenant administrators.
- **SC-013**: Both list screens, both form screens, the permission picker and the by-tenant tab each have automated coverage of their loading, empty, error, permission-gated and validation-failure behaviour, and both data services have automated coverage asserting every address and verb against the platform's route definitions.

## Assumptions

- **A-001 — Sorting is offered, but only on three columns.** *(amended 2026-08-21 by research finding R-201)* Both lists accept a sort instruction restricted to the record's identifier, its creation date and its last-update date, with the direction defaulting to newest-first. Name, email and role are **not** sortable, so those column headers MUST NOT appear sortable. This corrects the assumption carried by features 003 and 004, which were written when the platform did not yet support sorting; both are raised as **OPEN-15**.
- **A-002 — Page size.** The platform accepts a caller-supplied page size, held in the page address alongside the filters.
- **A-003 — Supported locales.** Exactly English and Arabic.
- **A-004 — Owning tenant is fixed at creation for both resources.** Neither the role update rules nor any route offers a way to move a role between tenants. A tenant administrator's tenant *is* accepted on update, so it remains editable — but always correlated with the role.
- **A-005 — Existing foundation is reused.** The permission picker, avatar input, password validators, status indicators, confirmation dialogs, paginated-list machinery, tenant option source, cross-tenant list pattern, application shell and translation layer already exist from features 002, 003 and 004.
- **A-006 — Design source.** The reference admin template already adopted by this application is the only visual source.
- **A-007 — Self-modification limits do not apply.** A platform operator is never one of these tenant administrators, so the self-edit refusals that constrain the platform Admins feature have no equivalent here.
- **A-008 — The permission catalogue is authentication-gated only.** Any signed-in operator can read it, so the role form's permission picker works even for an operator who cannot view the roles list (**C-009**).

## Verified Contract Constraints

Established by reading the platform's source. These MUST NOT be re-litigated during planning.

- **C-001 — The administrator list omits phone, username, sign-in history and timestamps.** The list query selects a fixed subset of columns while its representation emits the full record, so those fields are empty on every list row. The **detail** view applies no such restriction and returns them correctly. FR-023 and FR-024 are the consequence. Recorded as **OPEN-9**.
- **C-002 — The unpaginated role listing accepts no tenant filter.** It accepts a search term only, so it cannot supply a tenant-scoped role picker. The paginated role listing does accept a tenant filter and must be used instead. FR-029 is the consequence.
- **C-003 — Administrator uniqueness is per tenant, not global.** Email, phone and username are unique within a tenant, matching the platform's composite database constraints. Two tenants may share any of them.
- **C-004 — Role name uniqueness is global per locale, not per tenant.** Unlike administrators, the role name check is not scoped to the owning tenant, so two tenants cannot both hold a role of the same name in the same locale. This is inconsistent with roles being tenant-owned and is almost certainly unintended. The interface surfaces the refusal rather than reproducing the rule. Recorded as **OPEN-10**.
- **C-005 — Grant type is written as a word and read as a number.** The platform accepts `all` or `custom` on write but reports an integer on read. Both forms must be handled; neither may be hard-coded. This matches the application-wide correction already recorded for the platform Roles feature.
- **C-006 — A role's owning tenant is required at creation and absent on update.** The role create rules require a tenant; the update rules contain no tenant rule at all, so a role cannot be moved between tenants. An administrator's tenant, by contrast, *is* accepted on update and so remains editable — always correlated with the role under **C-002**. FR-010 and FR-011 are the consequence.
- **C-007 — A role's owning tenant is unknowable from any role response.** *(sharpened 2026-08-21 by research finding R-203)* Neither the list nor the detail representation exposes a tenant object **or** a tenant identifier. The controller does eager-load the tenant relation — it simply discards it before serializing. There is therefore no second request that could recover it and no client-side derivation. FR-008 is satisfied instead by requiring a tenant selection before the list renders, so scope is unambiguous by construction. Recorded as **OPEN-11**.
- **C-008 — Deactivate and restore are gated inconsistently.** Deactivating an administrator is governed by the **delete** permission while restoring one is governed by the **edit** permission. FR-003 requires matching the platform exactly rather than applying a more intuitive mapping.
- **C-009 — The tenant permission catalogue is authentication-gated only.** It carries no permission middleware, so any signed-in operator can read it.
- **C-010 — Administrator export and import have no retrieval path.** The platform accepts an export request and returns a job reference, and accepts an import dry-run, but exposes **no** status route and **no** download route for either. Tenants and Tenant Branches both expose the full set; tenant administrators do not. Resolved by **D-004**.

## Resolved Decisions

- **D-004 — Tenant-administrator export and import are deferred.** *(resolved 2026-08-21)* Verified against the platform's route file: `POST /export`, `POST /import` and `POST /import/validate` exist, but the corresponding `export/{job}/status`, `export/{job}/download` and `import/validate/{job}/status` routes — all three of which Tenants and Tenant Branches expose — do not. An operator could start an export and never collect it. **Decision: withhold User Story 7** from this feature. FR-002 and FR-018a make the exclusion testable.

  *Follow-up to raise with the platform team*: add the three missing routes so tenant-administrator bulk tooling matches the pattern already established for Tenants and Tenant Branches. The story returns to scope once they land. Tracked as **OPEN-12**.

## Open Items

- **OPEN-9 — The administrator list returns no phone, username, sign-in history or timestamps** while advertising all of them. Recommend selecting the remaining columns or removing them from the list representation. Non-blocking; FR-023 ships around it.
- **OPEN-10 — Role names are unique globally rather than per tenant.** Two tenants cannot both define a "Manager" role. Recommend scoping the uniqueness rule to the owning tenant, consistent with how administrator uniqueness is already scoped.
- **OPEN-11 — Role rows carry no owning tenant.** FR-008 requires one on every row. Recommend adding the tenant to the role representation and eager-loading it. Until then, the interface must resolve it from data it already holds; the mechanism is owned by `/speckit-plan` and must not become a request per row.
- **OPEN-12 — Administrator export and import cannot be retrieved.** No status or download routes exist. Recommend adding the same three routes Tenants and Tenant Branches already expose. User Story 7 is deferred until then (**D-004**).
