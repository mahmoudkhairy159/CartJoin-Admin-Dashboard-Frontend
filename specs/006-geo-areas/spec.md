# Feature Specification: Geo / Areas (Countries, States, Cities)

**Feature Branch**: `006-geo-areas`

**Created**: 2026-08-22

**Status**: Draft

**Input**: User description: "Platform Admin frontend Area module (Geo: Countries, States, Cities) — full CRUD feature plus integration corrections to existing features that consume Area models (tenant-branches, tenant-admins), and the minimal backend enhancements required."

## Overview

The platform's geography reference tree — **countries → states → cities** — is currently
maintained only by database seeders. Platform operators have no way to add a country, correct a
misspelt city name, deactivate a region the marketplace has stopped serving, or export the tree
for review. At the same time, several already-shipped screens (tenant branches, tenant admins)
store or display geography identifiers that no operator can read, set, or verify, because the
platform reports raw numeric identifiers and offers no picker.

This feature delivers operator-facing management of the geography tree and closes the gaps in the
screens that consume it.

## Clarifications

### Session 2026-08-22

Every open question was resolved from repository evidence rather than referred back. Each decision
below names the source that settles it.

- **Q: Which feed backs the cascading pickers — the parent-scoped reads or the dropdown feeds?**
  **A: the dropdown feeds, filtered by parent.** `StateController::getByCountryId()` and
  `CityController::getByCountryId()/getByStateId()` pass no filters at all
  (`StateController.php:120-133`, `CityController.php:120-148`), so those routes cannot search and
  cap at ten rows. `listDropdown()` honours `search`, `isActive` and the parent ids
  (`StateController.php:103-118`, `CityController.php:103-118`). This is a deliberate deviation
  from `frontend-implementation-plan.md:629`, recorded here and in the plan's research notes. The
  parent-scoped reads stay unused by this feature.

- **Q: Should pickers hide inactive geography?**
  **A: no.** The platform-admin guard is exempt from the active scope
  (`app/Scopes/ActiveScope.php:15-23`), and this surface exists to manage inactive rows. Pinning
  `isActive=1` would make a city whose state was deactivated impossible to re-open for editing,
  because the picker could no longer resolve the stored id to a name. Inactive options are offered
  and are visually marked as inactive instead.

- **Q: What are the geography screens' addresses?**
  **A: `/geo/countries`, `/geo/states`, `/geo/cities`,** each with the standard
  `new` / `:id` / `:id/edit` children, under one `Geo` navigation group — matching the "Platform →
  Geo" grouping in `frontend-implementation-plan.md:274` and the screen table already recorded in
  the feature's contract notes.

- **Q: Is the delete confirmation's cascade warning backed by real counts?**
  **A: yes, best-effort.** `states.country_id` and `cities.{state_id,country_id}` are
  `onDelete('cascade')` in the migrations, and the child counts are obtainable from the existing
  list reads' `pagination.total`. There is no impact-preview endpoint, so a failed count degrades
  to the warning without numbers rather than blocking the dialog.

- **Q: Which document records this feature?**
  **A: `admin-dashboard-frontend-documentation/features/area.md`.** The existing `geo-areas.md` contract notes are moved to
  that name — matching the backend module and the requested deliverable — and the two inbound
  references (`currencies.md`, `core-config.md`) are updated in the same change. There is no second
  copy.

- **Q: How far do the platform-side changes go?**
  **A: additive only, three changes.** Resolved geography names on the two address resources that
  already ship identifiers; a city's owning state correlated to its owning country; and existence
  plus correlation rules on tenant-administrator address geography, which today accepts any
  integer (`StoreTenantAdminRequest.php:57-59`). Nothing an already-shipped screen reads is
  changed or removed.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Maintain the country list (Priority: P1)

A platform operator responsible for market coverage opens the Geo → Countries screen, searches for
a country, and corrects its English and Arabic names, its country code, its dialling code and its
map coordinates. When the marketplace stops serving a market, the operator deactivates that country
rather than deleting it. When a genuinely wrong record must go, the operator deletes it and is told,
before confirming, exactly how many states and cities will disappear with it.

**Why this priority**: Countries are the root of the tree. Nothing below them can be managed, and
no address picker anywhere in the product can work, until this level is manageable. It is also the
smallest complete slice: shipped alone it already replaces a seeder-and-SQL workflow.

**Independent Test**: Fully testable by listing, filtering, creating, editing, activating,
deactivating, exporting and deleting a country without touching states or cities.

**Acceptance Scenarios**:

1. **Given** an operator with country-view permission, **When** they open the countries screen,
   **Then** they see a paginated list showing each country's code, name in the current interface
   language, dialling code and active/inactive status.
2. **Given** the list, **When** the operator types part of a country name or code into search,
   **Then** the list narrows server-side and the search term is reflected in the page address so
   the filtered view can be shared or reloaded.
3. **Given** the create form, **When** the operator submits without an Arabic name, **Then** the
   Arabic name field is marked invalid with the platform's own message and nothing is saved.
4. **Given** an existing country whose code duplicates another, **When** the operator submits,
   **Then** the code field shows the duplicate-code error returned by the platform.
5. **Given** an active country, **When** the operator flips its status, **Then** the control is
   disabled until the platform answers and the row afterwards shows the new status read back from
   the platform, never an optimistic guess.
6. **Given** a country that owns states and cities, **When** the operator chooses delete, **Then**
   the confirmation names the country, states that deletion also removes its states and cities,
   and shows how many of each.
7. **Given** an operator without country-export permission, **When** they view the list, **Then**
   no export control is offered.

---

### User Story 2 - Maintain states and cities beneath their parents (Priority: P1)

The same operator manages states within a country and cities within a state. Creating a state
requires choosing its country; creating a city requires choosing a country and then a state, where
the state choices are limited to the chosen country. Both lists can be narrowed to a single parent,
and both show the parent's name on every row so an operator never has to guess which "Springfield"
they are looking at.

**Why this priority**: States and cities are what the rest of the product actually references.
Without them the country screen is decorative. They also introduce the parent-scoped picker that
every address screen in the product will reuse.

**Independent Test**: Testable by creating a country, then creating a state under it, then a city
under that state, and confirming each list can be filtered by its parent and each row names its
parent.

**Acceptance Scenarios**:

1. **Given** the city create form with no country chosen, **When** the operator opens the state
   picker, **Then** it is disabled and explains that a country must be chosen first.
2. **Given** a city form with a country and state chosen, **When** the operator changes the
   country, **Then** the state choice is cleared and the state picker reloads for the new country.
3. **Given** an existing city being edited, **When** the form opens, **Then** both the country and
   the state are pre-selected and shown by name, not by identifier.
4. **Given** a country that has no states yet, **When** the operator opens the state picker for it,
   **Then** an explanatory "no states for this country" message is shown, not an error.
5. **Given** the cities list, **When** the operator filters by a country and then by a state,
   **Then** both filters are reflected in the page address and both are shown as removable chips.
6. **Given** an operator saving a city, **When** the chosen state does not belong to the chosen
   country, **Then** the save is refused before it reaches the platform.

---

### User Story 3 - Read geography wherever it is referenced (Priority: P2)

Screens that already store geography — a tenant branch's address, a tenant administrator's address
— show the country, state and city by **name** rather than by identifier, and the tenant
administrator form lets the operator choose them with the same cascading picker used on the geo
screens. An operator reviewing a tenant administrator can see "Egypt / Cairo Governorate / Cairo"
instead of "12 / 34 / 77", and can set or correct those values.

**Why this priority**: This is corrective work on already-shipped screens. It is valuable but
depends on Stories 1 and 2 existing first, and the screens remain usable (if opaque) without it.

**Independent Test**: Testable by opening an existing tenant administrator with stored geography
identifiers and confirming names are rendered, then changing the city through the form and
confirming the change persists.

**Acceptance Scenarios**:

1. **Given** a tenant administrator whose address stores a country, state and city, **When** the
   operator opens the detail screen, **Then** all three are rendered as names in the current
   interface language.
2. **Given** the tenant administrator edit form, **When** the operator picks a country, state and
   city and saves, **Then** those values are stored and shown on the detail screen afterwards.
3. **Given** a tenant administrator address that stores geography identifiers, **When** the
   operator edits an unrelated field and saves, **Then** the stored geography is preserved
   unchanged.
4. **Given** a tenant branch whose address carries geography identifiers, **When** the operator
   opens the branch detail screen, **Then** the country, state and city are rendered as names.
5. **Given** any of those identifiers pointing at a record that no longer exists, **When** the
   screen renders, **Then** it shows a neutral placeholder rather than an error.

---

### User Story 4 - Take the geography tree away for review (Priority: P3)

An operator downloads the current countries, states or cities as a spreadsheet that reflects
exactly the filters visible on screen, so the file can be reviewed offline or shared with a
partner.

**Why this priority**: Genuinely useful and permission-gated, but the tree is manageable without
it.

**Independent Test**: Testable by filtering a list, downloading, and confirming the file contains
only the filtered rows.

**Acceptance Scenarios**:

1. **Given** a filtered list, **When** the operator downloads, **Then** the file is delivered
   directly with no waiting screen and no job to monitor.
2. **Given** filters that match nothing, **When** the operator downloads, **Then** an informational
   "nothing matches these filters" message is shown rather than an error or a corrupt file.
3. **Given** an operator lacking export permission for that resource, **When** they view the list,
   **Then** the download control is absent.

---

### Edge Cases

- An operator opens a filtered list at a page number beyond the last page (a stale bookmark): the
  view recovers to the last real page instead of showing an empty table.
- An operator double-clicks the active/inactive control: only one change is sent, because the
  control is disabled while a change is in flight and the platform's flip is not idempotent.
- A country is deactivated while some of its states remain active: child rows continue to show
  their own status, and the parent's status is visible alongside so the inconsistency is legible.
- The interface language is switched while a picker holds cached options: cached names are
  discarded so nothing is left showing the previous language.
- A city is created with coordinates typed by hand rather than picked on a map: values outside the
  valid latitude/longitude ranges are refused before submission.
- An operator holds view permission but not update permission: rows render, but no edit, status or
  delete affordance appears.
- An operator opens a geography record that has been deleted by someone else: a not-found state is
  rendered and the operator stays signed in.
- Deleting a state or country fails because something still references it: the failure is explained
  in the operator's language rather than shown as a generic error.

## Requirements _(mandatory)_

### Functional Requirements

#### Geography management (all three levels)

- **FR-001**: The system MUST offer a list screen for each of countries, states and cities, with
  server-side pagination, server-side search, and the filters that level supports.
- **FR-002**: The system MUST keep every list's search, filters, page, page size and sort in the
  page address so a view is shareable and survives reload.
- **FR-003**: Each list MUST render distinct loading, empty, "no results for these filters",
  error-with-retry and out-of-range-page states.
- **FR-004**: The system MUST offer a create form and an edit form per level, each requiring a name
  in every supported interface language.
- **FR-005**: Every form MUST map field-level validation failures returned by the platform onto the
  corresponding control, including per-language name fields.
- **FR-006**: Every form MUST warn before the operator navigates away with unsaved changes.
- **FR-007**: The system MUST offer a detail screen per level showing every stored attribute,
  including all language variants of the name and the parent chain where applicable.
- **FR-008**: The system MUST offer an active/inactive control per record that reads the resulting
  status back from the platform rather than assuming it, and that is disabled while a change is in
  flight.
- **FR-009**: The system MUST require confirmation before any deletion, and for countries and
  states MUST state in the confirmation that dependent records are removed too, including the
  counts of dependent records where they can be determined.
- **FR-010**: The system MUST offer a direct download of each level's current, filtered contents to
  operators holding that level's export permission, and MUST render an informational message —
  not an error — when the filtered set is empty.
- **FR-011**: Every action MUST be gated in the interface by the permission the platform enforces
  for it, with view, create, update, delete and export treated as separate permissions per level.
- **FR-012**: Route entry MUST be gated on the corresponding view/create/update permission, and a
  denied entry MUST land on the existing permission-denied screen.

#### Level-specific

- **FR-013**: Countries MUST expose search and status filters only; no other filter may be offered,
  because no other filter is honoured.
- **FR-014**: Countries MUST capture a code, a dialling code, a name per language, map coordinates
  and a status; the code must be unique.
- **FR-015**: States MUST expose search, status and owning-country filters, MUST capture an
  optional short code, MUST require an owning country, and MUST show the owning country's name on
  every row.
- **FR-016**: Cities MUST expose search, status, owning-country and owning-state filters, MUST
  require both an owning country and an owning state, and MUST show both parents' names on every
  row.
- **FR-017**: The city form MUST prevent an owning state that does not belong to the chosen owning
  country from ever being submitted.
- **FR-018**: Map coordinates MUST be carried without numeric re-formatting, exactly as the
  platform stores and expects them.

#### Cascading geography picker (shared)

- **FR-019**: The system MUST provide one reusable cascading country → state → city picker, usable
  by any screen that captures an address, with each level searchable and each level's options
  limited to the chosen parent.
- **FR-020**: Choosing or clearing a parent MUST clear every dependent level's selection.
- **FR-021**: A dependent level with no chosen parent MUST be disabled and MUST explain why.
- **FR-022**: The picker MUST render its own loading, empty ("no options for this parent") and
  error-with-retry states without discarding the parent selection.
- **FR-023**: Options MUST be requested with an explicit page size so a picker never silently shows
  only the first handful of choices.
- **FR-024**: Picker option sets MAY be cached per parent and per interface language; any change to
  a record MUST discard that record's cached options and every dependent level's cached options.

#### Consuming screens (corrective)

- **FR-025**: The tenant branch detail screen MUST render the address's country, state and city as
  names when they are present, and a neutral placeholder when they are absent or unresolvable.
- **FR-026**: The tenant administrator detail screen MUST render the address's country, state and
  city as names on the same terms.
- **FR-027**: The tenant administrator form MUST let the operator choose the address's country,
  state and city using the shared cascading picker, and MUST preserve any already-stored values the
  operator does not change.
- **FR-028**: Screens that display geography names MUST NOT issue a request per row to resolve
  them.
- **FR-029**: No consuming screen may offer a geography control for a field the platform does not
  accept from this surface.

#### Navigation and discoverability

- **FR-030**: The three screens MUST appear as a grouped Geo section in the main navigation, each
  entry hidden when its own view permission is missing, and the group hidden when all three are.

#### Cross-cutting

- **FR-031**: All operator-visible copy MUST come from the interface's translation layer in both
  supported languages.
- **FR-032**: Codes, dialling codes and coordinates MUST render with their own text direction so
  they are not visually reordered inside right-to-left text.
- **FR-033**: Every screen MUST be usable and correctly laid out in light mode, dark mode,
  left-to-right, right-to-left, and at mobile and desktop widths.
- **FR-034**: A not-found response MUST render a not-found state and a permission-denied response
  MUST render a permission error; neither may end the operator's session.

#### Platform-side prerequisites

- **FR-035**: The platform MUST report the resolved country, state and city **names** alongside the
  identifiers on any address it already returns to this surface, so consuming screens need no extra
  request.
- **FR-036**: The platform MUST refuse a city whose owning state does not belong to its owning
  country, and MUST refuse address geography identifiers that do not exist, returning the same
  field-level validation shape as every other rule.
- **FR-037**: Any platform change made for this feature MUST be additive to existing responses and
  MUST NOT change or remove a field an already-shipped screen reads.

### Key Entities

- **Country**: A sovereign market. Identified by a short code, carries a dialling code, a name per
  supported language, map coordinates and an active flag. Owns states and cities.
- **State**: A region within exactly one country. Carries an optional short code, a name per
  supported language, map coordinates and an active flag. Owns cities.
- **City**: A locality within exactly one state and one country. Carries a name per supported
  language, map coordinates and an active flag. Referenced by addresses across the product.
- **Geography option**: The minimal identifier-and-name pair a picker renders, scoped by parent.
- **Address geography reference**: The country/state/city a stored address points at, together with
  the resolved names needed to display it.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: An operator can add a new country, one of its states and one of its cities, from an
  empty starting point, in under three minutes without leaving the interface.
- **SC-002**: 100% of geography attributes the platform stores are visible somewhere in the
  interface, and 100% of the attributes the platform accepts from this surface are editable.
- **SC-003**: No screen that displays geography names issues more than one geography request per
  parent level per page view.
- **SC-004**: Zero saved cities have an owning state that belongs to a different owning country,
  measured across the interface's own validation and the platform's.
- **SC-005**: An operator deleting a country is told the number of dependent states and cities
  before confirming, in 100% of deletions where those counts are obtainable.
- **SC-006**: Every one of the three list screens, three forms and three detail screens renders
  correctly in light mode, dark mode, right-to-left and at a 375px viewport width.
- **SC-007**: An operator holding only view permission sees no create, edit, status, delete or
  export affordance on any of the nine screens.
- **SC-008**: Every operator-visible string on the feature resolves in both supported languages,
  with no untranslated keys.
- **SC-009**: A shared filtered list address, opened cold in a new session, reproduces the same
  filtered view including human-readable filter chips.

## Assumptions

- The two supported interface languages are English and Arabic, matching every other screen in this
  application; a name is required in both.
- Geography is platform-level reference data with no tenant dimension: there is no owning-tenant
  column, filter or header anywhere in this feature.
- Operator reads are not restricted to active records — an operator managing geography must be able
  to see and edit inactive rows — while pickers used for data entry default to offering active
  rows only.
- Deletion is genuinely destructive and cascades to dependents; there is no restore, no archive and
  no dry-run endpoint, so dependent counts shown in the confirmation are gathered from the existing
  list reads and are best-effort.
- Bulk import of geography is out of scope: no such capability exists on this surface and none is
  being requested.
- The existing shared list, table, filter, form, dialog, empty/error/not-found and permission
  building blocks are reused unchanged wherever they fit; this feature adds exactly two new shared
  pieces — a direct-download mode on the existing export control, and the cascading geography
  picker.
- Tenant branch addresses accept no geography identifiers from this surface, so that screen gains
  read-only display only; tenant administrator addresses do accept them, so that screen gains full
  editing.
- Platform-side work is limited to the smallest additions that unblock the above: resolved names on
  address responses, and the missing cross-field and existence validation. No behaviour an existing
  screen depends on is changed.

## Out of Scope

- Any surface other than the platform admin (tenant, vendor and storefront geography reads are
  untouched).
- Bulk import, reordering, merging or de-duplication of geography records.
- Postal-code, timezone or currency association with geography.
- Backfilling or correcting existing geography data.
- The platform's own internal geography caches beyond what this feature's writes already invalidate.
