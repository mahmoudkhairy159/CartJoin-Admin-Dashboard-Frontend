# Feature Specification: Administration — Roles & Admins

**Feature Branch**: `002-administration-roles-admins`

**Created**: 2026-08-17

**Status**: Draft

**Input**: User description: "Administration: Roles & Admins CRUD — the first Phase 4 identity slice of the Platform Admin dashboard. An Administration sidebar group containing Roles and Admins management, wired to the live admin-api endpoints in the Laravel Admin module. Validations mirror the backend Form Requests, filters mirror the backend Filter classes, responses mirror the backend Resources. This is the reference CRUD blueprint every later list/form feature clones." (full description: `prompt.md`)

## User Scenarios & Testing _(mandatory)_

### User Story 1 — Manage roles and the permissions they grant (Priority: P1)

A platform operator who is responsible for access control opens **Administration → Roles**, reviews the roles that exist, and creates a new role. They give the role a name and description in both English and Arabic, then choose whether the role grants **every** platform permission or only a **custom** subset. When they choose Custom, they are shown the full permission catalogue grouped by resource area, and they tick the individual permissions the role should carry. They save, see a confirmation, and land back on the role list with the new role present.

They can later open any role to review it, edit it, or delete it. Deletion is refused for the built-in super-admin role and for any role that still has administrators assigned to it — in both cases the operator is told why, in plain language, and stays on the page with their work intact.

**Why this priority**: Roles define the grant. No administrator can be created with meaningful access until at least one role exists, so this story must ship first and is independently valuable on its own.

**Independent Test**: Sign in as an operator holding the role permissions, then create a Custom role with a chosen subset of permissions, create an "All" role, edit one, and attempt to delete both a protected role and an in-use role. The feature delivers value with the Admins screens absent entirely.

**Acceptance Scenarios**:

1. **Given** an operator with permission to view roles, **When** they open the Roles list, **Then** they see a paginated list showing each role's name, whether it grants all or custom permissions, and how many administrators are assigned to it.
2. **Given** the Roles list, **When** the operator types into the search box, **Then** the list re-queries the server and shows only roles whose translated name matches, and the search text is reflected in the page address so the view can be reloaded or shared unchanged.
3. **Given** the role create form, **When** the operator supplies English and Arabic names, selects **Custom**, ticks at least one permission, and saves, **Then** the role is created, a success confirmation is shown, and the operator is returned to the role list.
4. **Given** the role create form with **All** selected, **When** the operator saves, **Then** the permission picker is not required and the role is created as granting every permission.
5. **Given** the role create form with **Custom** selected and no permission ticked, **When** the operator saves, **Then** the request is rejected and the permission picker shows the server's validation message.
6. **Given** a role name that already exists for a locale, **When** the operator saves, **Then** the error is shown against that specific locale's name field rather than as a generic banner.
7. **Given** the super-admin role, **When** the operator views it in the list or detail, **Then** the delete action is unavailable; if deletion is attempted anyway the server's refusal is surfaced as a message and the operator remains signed in.
8. **Given** a role with administrators assigned, **When** the operator confirms deletion, **Then** the deletion is refused and the message states how many administrators are still assigned.
9. **Given** an operator editing a role, **When** they navigate away with unsaved changes, **Then** they are asked to confirm before losing the changes.

---

### User Story 2 — Manage platform administrators (Priority: P1)

A platform operator opens **Administration → Admins** and sees every platform administrator with their avatar, name, username, email, phone, assigned role, active state, blocked state, and when the record was created. (When they last signed in is shown on the administrator's detail screen — the platform does not return it with the list.) They narrow the list by free-text search, by role, by active state, and by blocked state; the chosen filters live in the page address so the filtered view survives a reload and can be shared with a colleague.

They create a new administrator by supplying a name, email, phone, role, and password, optionally an avatar image and a birth date, and optionally a username (leaving username blank lets the server generate one). They can edit an existing administrator — changing the password is optional on edit, and the username is not editable. They can open an administrator's detail page and delete an administrator behind a confirmation.

**Why this priority**: Administrators are the actors. Together with Story 1 this is the minimum that lets a platform operator delegate operation of the marketplace, which is the entire point of the feature.

**Independent Test**: With at least one role present, list administrators, apply each filter and reload the page to confirm the filters persist, create an administrator with and without an avatar, edit one without changing the password, and delete one.

**Acceptance Scenarios**:

1. **Given** an operator with permission to view administrators, **When** they open the Admins list, **Then** they see a paginated list with each administrator's identity, contact details, role, active state, and blocked state.
2. **Given** the Admins list, **When** the operator sets a search term, a role, an active state, and a blocked state, **Then** the list re-queries the server with all four filters applied and every filter is represented in the page address.
3. **Given** a filtered Admins list, **When** the operator reloads the browser, **Then** the same filters are still applied and the same results are shown.
4. **Given** the create form, **When** the operator submits a name shorter than 6 characters, a malformed phone number, or a password that does not meet the password policy, **Then** each error is shown against its own field before or after submission and no administrator is created.
5. **Given** the create form, **When** the operator submits an email or phone that already belongs to another administrator, **Then** the server's uniqueness error is shown against the email or phone field specifically.
6. **Given** the create form, **When** the operator leaves username blank, **Then** the administrator is created successfully and the server generates the username.
7. **Given** the edit form, **When** the operator saves without entering a password, **Then** the administrator is updated and the existing password is unchanged.
8. **Given** the edit form, **Then** no username field is offered, and the username is never submitted.
9. **Given** the operator chooses an avatar image larger than the permitted size or of an unsupported type, **Then** they are told before the upload is attempted and the form is not submitted.
10. **Given** an administrator detail page, **When** the operator deletes the administrator and confirms, **Then** the administrator is removed and the operator is returned to the list with a confirmation.

---

### User Story 3 — Permission-aware navigation and actions (Priority: P1)

An operator only ever sees the parts of Administration their own grant covers. The **Administration** group appears in the sidebar only when they may view roles or administrators; a group with no permitted children is not rendered at all. Within each screen, create, edit, delete, deactivate, reactivate, export, and import actions are hidden or disabled unless the operator holds the matching permission. An operator holding only "view administrators" can browse the list and open a detail page but is offered no way to change anything.

**Why this priority**: Shipping the screens without gating would show every operator controls they cannot use, producing a screen full of failing actions on first contact. It is inseparable from Stories 1 and 2.

**Independent Test**: Sign in as an operator whose role grants only the view permissions and confirm no mutating control is reachable; sign in as a fully privileged operator and confirm every control appears.

**Acceptance Scenarios**:

1. **Given** an operator whose role grants neither role-viewing nor administrator-viewing, **When** they view the sidebar, **Then** the Administration group is absent.
2. **Given** an operator who may view administrators but not roles, **When** they view the sidebar, **Then** Administration is present containing only Admins.
3. **Given** an operator with only the administrator-view permission, **When** they open the Admins list, **Then** no create, edit, delete, deactivate, reactivate, export, or import control is offered.
4. **Given** an operator without permission for a screen, **When** they navigate directly to that screen's address, **Then** they are shown a forbidden state and remain signed in.

---

### User Story 4 — Suspend and restore administrator access (Priority: P2)

An operator who needs to remove someone's access quickly deactivates that administrator from the list or the detail page, behind a confirmation. The action is safe to repeat: deactivating an already-inactive administrator reports that nothing changed rather than reactivating them. Reactivating is a separate, separately-permitted action with the same repeat-safe behaviour. A single labelled active-state switch is also offered for operators who hold the general edit permission.

**Why this priority**: Suspension is the urgent operational lever, but it depends on the administrator list existing first.

**Independent Test**: Deactivate an active administrator, repeat the same action, then reactivate them and repeat that too, confirming the messages distinguish a real change from a no-op.

**Acceptance Scenarios**:

1. **Given** an active administrator, **When** the operator deactivates them and confirms, **Then** the administrator becomes inactive and a success message is shown.
2. **Given** an already-inactive administrator, **When** the operator deactivates them again, **Then** the system reports that they were already inactive and the administrator remains inactive.
3. **Given** an inactive administrator, **When** the operator reactivates them, **Then** they become active; repeating the action reports they were already active.
4. **Given** an operator who holds the edit permission, **When** they use the active-state switch, **Then** the administrator's active state flips and the resulting state is reported.
5. **Given** an operator lacking the deactivate permission, **Then** the deactivate control is not offered even though the reactivate control may be.

---

### User Story 5 — Privilege limits are explained, not silently enforced (Priority: P2)

When an operator attempts something the platform's privilege rules forbid — assigning a role more powerful than their own grant, modifying an administrator more privileged than themselves, deleting their own account, changing their own role or their own active/blocked state, or disabling the last remaining fully-privileged administrator — the attempt is refused, the platform's explanation is shown as a message, and the operator stays signed in with their work intact.

**Why this priority**: These refusals are guaranteed to occur in normal operation. Handling them as session failures or silent errors would be a severe usability defect, but the underlying screens must exist first.

**Independent Test**: As a non-fully-privileged operator, attempt to assign a fully-privileged role and to modify a more privileged administrator; as any operator, attempt to delete yourself and to change your own active state. Confirm each shows the explanation and leaves the session intact.

**Acceptance Scenarios**:

1. **Given** an operator whose grant is limited, **When** they try to create or edit a role granting **All** permissions, **Then** the attempt is refused with the platform's explanation and the operator remains signed in.
2. **Given** an operator whose grant is limited, **When** they assign a role containing permissions they do not themselves hold, **Then** the attempt is refused with an explanation.
3. **Given** any operator, **When** they attempt to delete their own administrator account, **Then** the attempt is refused with an explanation.
4. **Given** any operator, **When** they attempt to change their own role, active state, or blocked state, **Then** the attempt is refused with an explanation.
5. **Given** the last active fully-privileged administrator, **When** an operator attempts to deactivate, block, or delete them, **Then** the attempt is refused with an explanation.
6. **Given** any of the above refusals, **Then** the operator is never signed out and never sees a generic error page.

---

### User Story 6 — Bulk export and import of administrators (Priority: P2)

An operator exports the administrator list for offline review. The export runs as a background job: the operator starts it, sees that it is queued and then processing, and is offered a download once it completes. If the completed export has expired, they are offered a way to run it again rather than a broken download link. If it fails, they are told.

The operator can also import administrators from a spreadsheet, and can first run a dry-run validation that previews what the import would do. File type and size are checked before anything is uploaded.

**Why this priority**: Valuable for bulk operations but not required for the core management workflow.

**Independent Test**: Start an export, observe the status progress to completion, download the file; separately upload an oversized or wrong-type file and confirm it is rejected before upload.

**Acceptance Scenarios**:

1. **Given** an operator with export permission, **When** they start an export, **Then** they are told the job was queued and the status is displayed and refreshed until it reaches a final state.
2. **Given** an export that has completed, **When** the operator downloads it, **Then** the file is delivered.
3. **Given** an export that has expired, **Then** no download is offered and a re-run action is offered instead.
4. **Given** an export that has failed, **Then** the failure is shown to the operator.
5. **Given** the export status reaches any final state, **Then** status refreshing stops.
6. **Given** the operator leaves the screen while a job is still refreshing, **Then** refreshing stops immediately.
7. **Given** an export request that matches no administrators, **Then** the operator is told no records matched instead of being given an unusable job.
8. **Given** the import dialog, **When** the operator selects a file that is not a spreadsheet or exceeds the size limit, **Then** it is rejected locally with a clear message and nothing is uploaded.
9. **Given** a valid file, **When** the operator runs the dry-run validation, **Then** a preview job is started, its status is polled, and the resulting preview is shown when complete.
10. **Given** the operator is rate-limited by the server, **Then** a cooldown is shown with the retry affordance rather than a generic error.

---

### User Story 7 — Complete, resilient screen states (Priority: P3)

Every list and detail screen communicates clearly what is happening: a loading indication while data is being fetched, a distinct empty state when there is genuinely nothing to show, a distinct empty state when filters have excluded everything (offering to clear the filters), an error state with a retry when the request fails, and a not-found state when a record does not exist. Screens are usable in light and dark appearance, in left-to-right and right-to-left reading direction, and on both narrow and wide screens, with lists becoming stacked cards rather than horizontally scrolling tables on narrow screens.

**Why this priority**: Required for the definition of done and for the blueprint role of this feature, but the screens deliver their core value before this polish lands.

**Independent Test**: Force each state — slow response, no records, filtered-to-nothing, server error, unknown record id — and inspect each screen at narrow and wide widths in both appearances and both reading directions.

**Acceptance Scenarios**:

1. **Given** a list request in flight, **Then** a loading indication is shown and the previous content is not presented as current.
2. **Given** no records exist at all, **Then** an empty state is shown that offers the create action when the operator may create.
3. **Given** filters that exclude every record, **Then** an empty state is shown that offers to clear the filters.
4. **Given** a failed request, **Then** an error state with a retry action is shown.
5. **Given** a request for a record that does not exist, **Then** a not-found state is shown and the operator is not signed out.
6. **Given** a narrow screen, **Then** the list renders as stacked cards rather than requiring horizontal scrolling.
7. **Given** right-to-left reading direction, **Then** layout, alignment, and iconography mirror correctly on every screen in this feature.
8. **Given** keyboard-only operation, **Then** every control is reachable and focus is visible, and the current navigation item is announced as current.

---

### Edge Cases

- An operator's own permissions change while they have a screen open — the next action they attempt is refused by the server and the refusal is surfaced as a message, not a sign-out.
- A role is deleted by another operator between the list rendering and the operator opening it — the detail screen shows a not-found state.
- An administrator's assigned role is deleted or changed elsewhere — the list reflects the server's current value on the next fetch; no stale role is cached.
- The operator requests a page number beyond the last page (for example after records are deleted) — the screen recovers to a valid page rather than showing a permanent empty result.
- The permission catalogue returned by the platform contains a group or permission the interface has no label for — the raw permission identifier is displayed rather than a blank row, and it remains selectable.
- A role that grants **All** permissions carries no explicit permission list — the detail screen states that it grants everything rather than showing an empty permission list.
- An operator edits a role from **All** to **Custom**, or **Custom** to **All** — the previously ticked permissions are handled without leaving the form in a state that submits contradictory values.
- The operator submits a form twice by double-clicking — only one record is created.
- A birth date on or after today is rejected.
- The list is filtered by a role that has since been deleted — the list returns no records and the operator can clear the filter.
- An export download is requested for a job belonging to a different operator — the platform reports it as not found and the interface shows a not-found message.

## Requirements _(mandatory)_

### Functional Requirements

**Navigation and access**

- **FR-001**: The interface MUST present an **Administration** navigation group containing **Roles** and **Admins** entries.
- **FR-002**: Each navigation entry MUST be shown only when the signed-in operator holds the corresponding view permission, and the Administration group MUST be hidden entirely when neither entry is permitted.
- **FR-003**: Every screen in this feature MUST be reachable only by an authenticated operator holding the screen's required permission; a direct navigation without that permission MUST render a forbidden state and MUST NOT end the session.
- **FR-004**: Every mutating control (create, edit, delete, deactivate, reactivate, active-state switch, export, import) MUST be hidden or disabled unless the operator holds the specific permission that governs it.
- **FR-005**: Permission gating in the interface MUST be treated as presentation only; the interface MUST correctly handle a refusal from the platform even for an action it chose to display.

**Roles**

- **FR-006**: The Roles list MUST show, for each role, its name, its description, whether it grants all or a custom set of permissions, and the number of administrators assigned to it.
- **FR-007**: The Roles list MUST be paginated by the server, MUST request a caller-chosen page size, and MUST NOT paginate a server-paginated result in the browser.
- **FR-008**: The Roles list MUST support a free-text search that matches on the role's translated name, and the search term MUST be held in the page address.
- **FR-009**: The role create and edit forms MUST capture a name and a description for each supported locale (English and Arabic).
- **FR-010**: A role name MUST be required, MUST be at most 255 characters, and MUST be unique within its locale; a description MUST be optional but, when supplied, at least 6 and at most 5000 characters.
- **FR-011**: The role forms MUST require a choice between granting **all** permissions and granting a **custom** set, and MUST submit that choice using the platform's string representation (`all` or `custom`).
- **FR-012**: When **custom** is chosen, the form MUST present the platform's permission catalogue grouped by resource area, MUST allow individual permissions to be selected, and MUST require at least one selection.
- **FR-013**: When **all** is chosen, the permission picker MUST NOT be required and MUST NOT be submitted as a required selection.
- **FR-014**: The permission catalogue MUST be obtained from the platform rather than hard-coded, and every permission identifier used anywhere in this feature MUST come from the generated permission-key source rather than being written as a literal string.
- **FR-015**: The interface MUST render a role's permission-type as a readable label derived from the generated enumeration, correctly interpreting the numeric form the platform returns when reading and sending the string form when writing.
- **FR-016**: The role detail screen MUST present a read-only summary including name, description, permission type, assigned-administrator count, and — for a custom role — the permissions it grants.
- **FR-017**: Deleting a role MUST require an explicit confirmation.
- **FR-018**: The delete control MUST be unavailable for the built-in super-admin role.
- **FR-019**: A refusal to delete a protected or in-use role MUST be surfaced as the platform's own message, MUST leave the operator on the screen, and MUST NOT end the session.
- **FR-020**: Role updates MUST be submitted using the verb the platform's route declares for role updates.

**Administrators**

- **FR-021**: The Admins list MUST show, for each administrator, an identity cell combining avatar, name, and username, plus email, phone, assigned role, active state, blocked state, and the date the record was created. Last sign-in time MUST appear on the administrator detail screen rather than in the list: the platform's list serializer does not include it, so it is not available to the list at all. See plan.md deviation D-1.
- **FR-022**: The Admins list MUST be paginated by the server with a caller-chosen page size.
- **FR-023**: The Admins list MUST support filtering by free-text search, by role, by active state, and by blocked state, matching exactly the filters the platform accepts for this resource.
- **FR-024**: Every active filter and the current page MUST be held in the page address so the view survives reload and can be shared.
- **FR-025**: Active and blocked states MUST be sent to the platform in the platform's numeric boolean form and MUST be rendered as readable status indicators.
- **FR-026**: The administrator create form MUST capture name, email, phone, role, password with confirmation, and optionally username, birth date, avatar image, active state, and blocked state.
- **FR-027**: The administrator create form MUST allow username to be omitted entirely so the platform generates it, and MUST NOT submit an empty username.
- **FR-028**: The administrator edit form MUST NOT present or submit a username field.
- **FR-029**: The administrator edit form MUST make the password optional, applying the same password policy only when a password is supplied.
- **FR-030**: The interface MUST validate, before submission, that: name is present and between 6 and 256 characters; email is present and well-formed; phone is present and matches the platform's international format of a leading plus sign followed by 10 to 15 digits; birth date, when supplied, is a date before today; role is selected; and the password, when required or supplied, is 8 to 256 characters containing at least one lowercase letter, one uppercase letter, one digit, and one non-alphanumeric character, and matches its confirmation.
- **FR-031**: The avatar image MUST be restricted, before upload is attempted, to the image types the platform accepts and to the platform's maximum file size, with the size limit interpreted in the platform's own units rather than assumed.
- **FR-032**: When an avatar image is chosen, the create and update submissions MUST be sent in a form the platform can parse as a file upload; when no image is chosen, a plain submission is acceptable.
- **FR-033**: The role selector on the administrator forms MUST be populated from the platform's dedicated role-dropdown source rather than by paging the full role list.
- **FR-034**: Deleting an administrator MUST require an explicit confirmation.
- **FR-035**: Deactivate and reactivate MUST be offered as separate actions, each governed by its own permission, and each MUST correctly present the platform's distinct "already in that state" message as a non-error outcome.
- **FR-036**: A single labelled active-state switch MUST be offered, governed by the general administrator-edit permission, and MUST invoke the platform's dedicated toggle action — never the deactivate action.
- **FR-037**: The administrator detail screen MUST present identity, contact details, role, active and blocked state, sign-in history, and audit attribution where the platform supplies it, along with the permitted actions.

**Export and import**

- **FR-038**: Exporting administrators MUST be initiated as a background job, MUST display the job's progress by polling its status, and MUST offer the download only once the job has completed.
- **FR-039**: The interface MUST interpret job status as the platform's status name rather than a numeric code, and MUST handle queued, processing, completed, failed, and expired distinctly.
- **FR-040**: An expired export MUST offer a re-run action instead of a download link; a failed export MUST surface the failure.
- **FR-041**: Status polling MUST stop when the job reaches any final state and MUST stop immediately when the operator leaves the screen.
- **FR-042**: Importing administrators MUST accept only the spreadsheet types the platform accepts, MUST enforce the platform's maximum file size before upload, and MUST allow the optional chunk-size and override options within the platform's accepted ranges.
- **FR-043**: A dry-run import validation MUST be offered as a separate action that starts a preview job, polls its status, and presents the resulting preview.
- **FR-044**: The Roles screens MUST NOT offer an export action, because the platform provides none for roles.

**Cross-cutting behaviour**

- **FR-045**: Every list and detail screen MUST implement distinct loading, empty, filtered-empty, error-with-retry, and not-found states.
- **FR-046**: Field-level validation failures returned by the platform MUST be mapped onto the corresponding form fields, including locale-scoped role name fields and the permission selection.
- **FR-047**: A refusal based on the operator's privilege MUST be surfaced as the platform's message and MUST NOT end the session.
- **FR-048**: A request for a record that does not exist MUST render a not-found state and MUST NOT end the session.
- **FR-049**: A rate-limited request MUST be surfaced as a cooldown with a retry affordance.
- **FR-050**: A successful create or update MUST be handled correctly even though the platform returns only a confirmation message and no record body; the interface MUST NOT depend on a returned identifier.
- **FR-051**: Every form MUST warn before navigation away from unsaved changes.
- **FR-052**: Every user-visible string MUST come from the translation layer with both English and Arabic copy present.
- **FR-053**: Every screen MUST be verified in light and dark appearance, in both reading directions, and at narrow and wide widths, with narrow-width lists rendering as stacked cards.
- **FR-054**: Entity list results MUST NOT be cached across navigations and MUST be refetched after any mutation; only the permission catalogue and the role dropdown may be cached for the session.
- **FR-055**: No request originating from this feature may carry a tenant-identifying header, and no role or administrator payload may carry a tenant identifier — both resources are platform-scoped.

### Key Entities

- **Role**: A named, translatable grant of platform permissions. Carries a name and description per locale, a permission type (grants everything, or grants a custom set), the list of granted permission identifiers when custom, a count of administrators assigned to it, and audit attribution. One built-in role is protected from deletion. A role cannot be deleted while administrators are assigned to it.
- **Administrator**: A person who operates the platform. Carries name, username, email, phone, optional birth date, optional avatar, an active state, a blocked state, sign-in history (last sign-in, failed-attempt tracking), audit attribution, and exactly one assigned Role.
- **Permission**: An opaque identifier for one capability, presented to operators grouped by resource area with a human-readable label supplied by the platform. Permissions are never parsed or constructed by the interface.
- **Export/Import Job**: A background unit of work initiated by an operator, identified by a job reference, progressing through queued, processing, and then one of completed, failed, or expired. A completed export yields a downloadable file until it expires. A completed import validation yields a preview of the proposed changes. Jobs are visible only to the operator who started them.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: An operator can create a role with a chosen subset of permissions and then create an administrator holding that role, end to end, in under 3 minutes without consulting documentation.
- **SC-002**: 100% of the platform's accepted filters for each list are available in the interface, and 100% of active filters survive a page reload.
- **SC-003**: 100% of field-level validation failures returned by the platform are displayed against the correct field, with zero validation failures surfaced only as a generic banner.
- **SC-004**: 100% of privilege refusals, not-found responses, and rate-limit responses leave the operator signed in; zero of them cause a sign-out or a generic error page.
- **SC-005**: An operator holding only view permissions is presented with zero controls that would fail on activation.
- **SC-006**: Every list and detail screen demonstrably renders all five of its defined states (loading, empty, filtered-empty, error, not-found).
- **SC-007**: Every user-visible string is available in both English and Arabic, with zero untranslated identifiers rendered to the operator.
- **SC-008**: Every screen passes visual verification in light appearance, dark appearance, and right-to-left direction, at both narrow and wide widths.
- **SC-009**: An export job's status stops being polled within one polling interval of reaching a final state or of the operator leaving the screen, with zero polling activity persisting afterwards.
- **SC-010**: Every list request retrieves exactly one page from the server; zero screens retrieve a full collection to paginate locally.
- **SC-011**: Zero requests originating from this feature carry a tenant-identifying header.
- **SC-012**: Both list screens and both form screens have automated coverage of their loading, empty, error, permission-gated, and validation-failure behaviour, and both data services have automated coverage asserting their addresses and verbs against the platform's route definitions.

## Assumptions

- **A-001 — Sorting is not offered.** The platform's list endpoints for roles and administrators accept filters and a page size only; they expose no client-controlled sort parameter, and the ordering is fixed by the platform. The lists therefore present the platform's default ordering and no column is made sortable. This deliberately narrows the originally stated goal of "server-side paging, sorting and filtering" to what the platform actually supports. Recorded as **OPEN-1** below.
- **A-002 — Page size.** The platform defaults to 10 records per page and accepts a caller-supplied page size. The interface offers a small set of page-size choices and holds the chosen size in the page address alongside the filters.
- **A-003 — Supported locales.** The platform derives the required role translation locales from its own supported-language configuration; this feature assumes exactly English and Arabic, matching the rest of the application.
- **A-004 — Avatar size limit.** The platform expresses its maximum image size in kilobytes. The interface enforces that limit converted to bytes rather than assuming a binary megabyte.
- **A-005 — Import size limit.** The platform's import file limit is likewise expressed in kilobytes and is enforced client-side in the same converted form.
- **A-006 — Active-state switch is exposed.** A single labelled active-state switch is offered in addition to the separate deactivate and reactivate actions, as the originating description's stated default. It is governed by the general administrator-edit permission because the platform defines no dedicated toggle permission, and it never routes through the deactivate action.
- **A-007 — Blocked state is editable on the forms.** The platform requires a blocked value on both create and update, so the forms expose it as an explicit control rather than submitting a hidden default.
- **A-008 — Self-modification limits.** The platform refuses an operator's attempt to change their own role, active state, or blocked state, and their own deletion. The interface surfaces these refusals as messages; it does not attempt to reproduce the platform's privilege rules as client-side logic, since the rules depend on data the interface does not hold.
- **A-009 — The operator's own profile stays out of scope.** Editing the signed-in operator's own account remains the existing profile area; the administrator forms are for managing other people.
- **A-010 — Existing foundation is reused.** Session handling, permission gating, validation-error mapping, confirmation dialogs, avatar input, password validators, status indicators, the application shell, and the English/Arabic translation layer already exist from the authentication slice and are reused rather than rebuilt.
- **A-011 — Job visibility.** Export and import-preview jobs are scoped to the operator who started them; a job started by another operator is reported as not found. The interface presents that as a not-found message rather than a permission error.

## Open Items

- **OPEN-1**: The definition of done inherited from the master plan asks for server-side sorting on list screens. The platform's roles and administrators list endpoints accept no sort parameter (their controllers pass filters, relations, counts, and page size only). This feature therefore ships without sortable columns. Confirm whether that is acceptable for the blueprint, or whether a backend change should be raised so later features that clone this blueprint inherit sorting.
- **OPEN-2**: Administrator create and update accept an avatar file. The platform declares update as a `PUT` route, and file uploads cannot be carried on a `PUT` body in the platform's framework. The submission mechanism for an update that includes an image must be resolved during planning and recorded explicitly; the update must not silently fall back to sending a plain body without the image.
