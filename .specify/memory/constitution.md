<!--
Sync Impact Report
Version change: 1.0.0 -> 1.1.0
Modified principles:
- I. Code Quality Is Explicit (expanded: layering, generated-artifact rule, typing bans)
- II. Tests Define Expected Behavior (expanded: named layers, required test subjects, gate commands)
- III. UX Consistency Is A Product Requirement (expanded: required states, error policy, i18n/RTL)
- IV. Performance Budgets Are Enforced (expanded: measurable budgets, lazy routing, cleanup)
- V. Tenant Boundaries Are Non-Negotiable (expanded: admin-surface specifics, header ban)
Added sections:
- None (Project Standards and Development Workflow expanded in place)
Removed sections:
- None
Follow-up TODOs:
- None
-->

# Angular Multitenancy Ecommerce Admin Dashboard Frontend Constitution

## Core Principles

### I. Code Quality Is Explicit

Production code MUST follow the layering already declared for this application: components render
and delegate, feature API services extend `CrudApiService<T>` and own every HTTP call, and shared
logic lives behind a named, typed API. Components MUST NOT inject `HttpClient` directly, and token
or storage access MUST NOT occur outside `core/auth/token.storage.ts`.

The following are MUST NOT, without exception:

- `any` in exported signatures, and non-null assertions used to silence a type error rather than
  express a proven invariant.
- Hand-written enum values or permission keys. Both are generated into `@domain/enums` and
  `@core/authorization/permission-keys` and MUST be imported; the generated files MUST NOT be
  hand-edited.
- Parsing or string-matching a permission key. Keys are opaque.
- Numeric arithmetic on money. `DECIMAL(10,2)` values are strings end-to-end.

Dead code, unused exports, duplicated request/response shapes, and copy-pasted feature logic MUST
be removed or extracted before merge. Rationale: an admin surface with 58 feature areas and 377
endpoints is only maintainable if every feature is a recognizable clone of one blueprint.

### II. Tests Define Expected Behavior

Every feature or bug fix MUST include automated coverage at the lowest layer that can prove the
behavior, using Vitest via `@angular/build:unit-test`:

- **Unit** — pure logic, mappers, guards, interceptors, validators, envelope and pagination
  normalization.
- **Component** — list and form screens, covering loading, empty, error, permission-denied, and
  success states.
- **Integration/E2E** — authentication, tenant scoping, catalog, order, and navigation flows that
  unit and component tests cannot prove.

Each new feature API service MUST have unit tests asserting its paths and verbs against the
backend route file it mirrors. Each new list screen and form screen MUST have component tests.
Behavior that is knowable in advance MUST have a failing test written before implementation. Any
accepted test gap MUST be recorded in the task list with reason, risk, owner, and follow-up date;
an undocumented gap is a constitution violation, not a backlog item. Rationale: silent regressions
in a multitenant commerce back office surface as production data errors, not as visible failures.

### III. UX Consistency Is A Product Requirement

User-facing screens MUST use the shared design system and building blocks for layout, tables,
filters, forms, dialogs, navigation, validation, and empty/error presentation. A one-off visual or
interaction pattern requires written rationale plus screenshots in the feature's plan.

Every data-driven view MUST implement loading, empty, error, and permission-denied states. Every
destructive action MUST be behind a confirmation dialog. Every form MUST map 422 `errors` to the
corresponding fields and MUST guard against navigating away with unsaved changes.

HTTP failure handling MUST follow one policy: `404` renders a not-found state and never logs out;
`403` is surfaced as a permission error and never logs out; `429` is surfaced as a cooldown with
the retry affordance. Frontend permission gating is UX only — it MUST NOT be described or relied
on as access control.

Interactive controls MUST use semantic HTML, visible focus states, accessible labels, and keyboard
operation; ARIA is added only where semantic HTML cannot express the state or relationship. All
user-visible copy MUST come from the i18n layer, and every screen MUST be verified in light mode,
dark mode, and RTL, at mobile and desktop widths. Rationale: operators repeat the same high-volume
tasks across dozens of screens and cannot absorb per-screen variation.

### IV. Performance Budgets Are Enforced

Feature areas MUST be lazily loaded routes; nothing outside core, auth, and layout may enter the
initial bundle. Any change that materially increases initial load cost — a new third-party
dependency, a non-lazy route, an added font, or an uncompressed asset — MUST state the measured
delta and the justification in the feature's plan.

Lists MUST be server-side paginated, sorted, and filtered from `Paginated<T>`; client-side paging
of a server-paginated resource is prohibited. Views that can render large collections MUST use
pagination, virtual scrolling, or incremental loading before realistic data volume is reached.
Derived state MUST use signals or computed values rather than recomputation in templates.

Every subscription, poll, timer, observer, and event listener MUST have explicit teardown. Polling
intervals MUST be declared in the plan with their interval and stop condition. Performance-
sensitive work MUST state expected data volume, rendering strategy, and dependency impact before
implementation. Rationale: admin throughput degrades first under real catalog, order, and tenant
data volume, which is exactly where this application is used.

### V. Tenant Boundaries Are Non-Negotiable

This application is the Platform Admin surface for the `admin-api` guard, and it is central by
design: `tenant_id` is a legitimate create-payload field and a legitimate `?tenantId=` list filter
here. That privilege carries obligations.

The `X-Tenant-ID` header MUST NOT be sent from this application, and no multi-guard machinery
(per-surface tokens, workspace switching, tenant-header interceptors) may be added to it. Every
cross-tenant list MUST display the owning tenant so a record's scope is never ambiguous. Tenant
scope for a view MUST come from a typed route parameter, session, or store — never inferred from a
display label or mutable UI state. Cross-tenant filter state MUST live in the URL query so a
filtered view is shareable and survives reload. Rationale: on the one surface that can legitimately
cross tenants, ambiguity about which tenant a record belongs to is the highest-impact defect class.

## Project Standards

The Angular CLI project structure, `npm` as package manager, npm scripts, and TypeScript
configuration declared in `package.json` are the development contract. New tooling MUST integrate
with that contract rather than replace it without an approved constitution or plan amendment. The
global Bun preference is explicitly overridden here.

Backend behavior MUST NOT be invented. An endpoint, field, status code, enum value, or permission
key that does not appear in a module route file or the Admin Postman collection does not exist;
uncertainty is recorded as an open question in the implementation plan rather than guessed. Where
the backend prose documentation and the route files disagree, the route files win.

Generated artifacts (`src/app/domain/enums/*.ts`, `src/app/core/authorization/permission-keys.ts`)
are committed, never hand-edited, and regenerated with `npm run gen:types` after any backend
change. `npm run gen:types:check` MUST pass before merge.

Export features MUST implement the correct mode for the resource — asynchronous job with polling
and download, or synchronous file stream — and asynchronous exports MUST handle the expired state
with a re-run action rather than a dead link. Uploads MUST enforce the presigned-URL limits
client-side before requesting a URL.

## Development Workflow

Each Spec Kit spec, plan, and task list MUST state the implications for code quality, testing, UX
consistency, performance, and tenant boundaries. A design or implementation task that omits one of
these areas MUST state why it does not apply.

Before merge, affected work MUST pass `npm test`, `npm run build`, and `npm run gen:types:check`.
Any exception MUST be time-boxed and recorded with owner, risk, and follow-up date. UI changes MUST
include screenshots or an equivalent visual verification note covering the changed states in light,
dark, and RTL.

Code review MUST verify: layering (no `HttpClient` in components, no storage access outside the
token storage module), generated keys and enum values used rather than literals, complete loading/
empty/error/permission-denied states, 422 field mapping, correct 403/404/429 handling, teardown for
every subscription and timer, justified bundle and dependency cost, and the absence of
`X-Tenant-ID`. A review comment identifying a constitution violation MUST be resolved before
release or converted into an approved, tracked exception.

## Governance

This constitution supersedes conflicting project guidance for code quality, testing standards, UX
consistency, performance requirements, and tenant boundary rules. Amendments MUST be proposed as a
documentation change to this file with rationale, migration notes for active specs, and the
required version bump.

Versioning follows semantic versioning. MAJOR versions remove, weaken, or redefine existing
principles. MINOR versions add principles, add required checks, or materially expand governance.
PATCH versions clarify wording without changing obligations. The Last Amended date MUST change
whenever constitution text changes.

Compliance review MUST occur during `$speckit-plan`, `$speckit-tasks`, code review, and release
readiness. Any accepted exception MUST identify the violated rule, the business reason, the
approver, the owner, and the expiration or remediation date. Active specs and task lists MUST be
rechecked after every MAJOR or MINOR amendment.

**Version**: 1.1.0 | **Ratified**: 2026-08-15 | **Last Amended**: 2026-08-15
