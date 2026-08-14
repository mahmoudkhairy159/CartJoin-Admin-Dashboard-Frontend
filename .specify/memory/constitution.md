<!--
Sync Impact Report
Version change: unversioned template -> 1.0.0
Modified principles:
- PRINCIPLE_1_NAME -> I. Code Quality Is Explicit
- PRINCIPLE_2_NAME -> II. Tests Define Expected Behavior
- PRINCIPLE_3_NAME -> III. UX Consistency Is A Product Requirement
- PRINCIPLE_4_NAME -> IV. Performance Budgets Are Enforced
- PRINCIPLE_5_NAME -> V. Tenant Boundaries Are Non-Negotiable
Added sections:
- Project Standards
- Development Workflow
Removed sections:
- None
Follow-up TODOs:
- None
-->

# Angular Multitenancy Ecommerce Admin Dashboard Frontend Constitution

## Core Principles

### I. Code Quality Is Explicit
Production code MUST use Angular, TypeScript, and RxJS idioms that are already established in
the project. Components, services, guards, resolvers, and utilities MUST have focused
responsibilities and typed inputs and outputs. Shared logic MUST live behind named APIs instead
of being copied across features. Dead code, unused exports, hidden side effects, and broad
`any` usage MUST be removed before merge. Rationale: predictable admin workflows require code
that future changes can safely understand, test, and extend.

### II. Tests Define Expected Behavior
Every feature or bug fix MUST include automated coverage at the lowest practical layer: Vitest
unit tests for pure logic, Angular component tests for UI state, and end-to-end coverage for
critical tenant, authentication, catalog, order, or navigation workflows. New or changed
behavior MUST be represented by failing tests before implementation when the behavior is
knowable. Any test gap MUST be recorded with the reason, risk, owner, and follow-up date.
Rationale: tests protect multitenant commerce workflows from silent regressions.

### III. UX Consistency Is A Product Requirement
User-facing screens MUST follow one coherent admin dashboard language for layout, spacing,
tables, filters, forms, navigation, validation, and recovery from errors. Reusable UI
components MUST be used for recurring controls and patterns. One-off visual or interaction
patterns require documented rationale and screenshots. Loading, empty, error, disabled,
validation, and success states MUST be implemented for each interactive workflow. Rationale:
operational users need predictable interfaces for repeated, high-volume tasks.

### IV. Performance Budgets Are Enforced
Routes and interactions MUST be designed for fast perceived response on typical business
hardware. Production builds MUST pass `npm run build`; any new route bundle, image, or
third-party dependency that materially increases load cost MUST include a written reason.
Lists, dashboards, and forms MUST use pagination, virtual scrolling, memoized or computed
state, or incremental loading before realistic data volume can block rendering. Rationale:
admin productivity depends on responsive views under real catalog, order, and tenant data
volume.

### V. Tenant Boundaries Are Non-Negotiable
All tenant-scoped data access, routing, UI state, cache keys, and persistence MUST carry
explicit tenant context. Components MUST NOT infer tenant identity from display labels or
mutable UI state when a typed route, session, or store source is available. Shared admin
features MUST be evaluated against tenant isolation, role permissions, and cross-tenant data
leakage before release. Rationale: a multitenant admin system fails when data separation is
ambiguous.

## Project Standards

The Angular CLI project structure, npm scripts, TypeScript configuration, and package manager
declared in `package.json` are the default development contract. New tooling MUST integrate with
that contract instead of replacing it without an approved constitution or plan amendment.

Accessibility is part of UX consistency. Interactive controls MUST use semantic HTML, visible
focus states, labels, and keyboard-operable behavior. ARIA MUST be added only when semantic HTML
does not express the required state or relationship.

Data-driven views MUST define loading, empty, error, and permission-denied behavior. User input
MUST be validated close to the form boundary and protected again before service calls or route
transitions. Error messages MUST identify the failed action and give a recoverable next step
when recovery is available.

Performance-sensitive work MUST state expected data volume, rendering strategy, and dependency
impact in the associated spec or plan. Features that add polling, subscriptions, large tables,
media, or third-party scripts MUST include cleanup behavior and measurable acceptance criteria.

## Development Workflow

Each Spec Kit feature spec, plan, and task list MUST include the implications for code quality,
testing, UX consistency, tenant isolation, and performance. Design or implementation tasks that
skip one of these areas MUST explicitly state why it is not applicable.

Before merge, affected work MUST pass `npm test` and `npm run build` unless the task records a
time-boxed exception with owner, risk, and follow-up date. UI changes MUST include screenshots
or an equivalent visual verification note for the changed states. Critical tenant,
authentication, catalog, order, and navigation flows MUST receive end-to-end or integration
coverage when unit and component tests cannot prove the behavior.

Code review MUST verify that new abstractions remove real duplication or risk, that public APIs
are typed, that error and loading states are complete, and that new dependencies or bundle cost
are justified. Review comments that identify constitution violations MUST be resolved before
release or converted into approved, tracked exceptions.

## Governance

This constitution supersedes conflicting project guidance for code quality, testing standards,
UX consistency, performance requirements, and tenant boundary rules. Amendments MUST be proposed
as a documentation change to this file with rationale, migration notes for active specs, and the
required version bump.

Versioning follows semantic versioning. MAJOR versions remove, weaken, or redefine existing
principles. MINOR versions add principles, add required checks, or materially expand governance.
PATCH versions clarify wording without changing obligations. The Last Amended date MUST change
whenever constitution text changes.

Compliance review MUST occur during `$speckit-plan`, `$speckit-tasks`, code review, and release
readiness. Any accepted exception MUST identify the violated rule, the business reason, the
approver, the owner, and the expiration or remediation date. Active specs and task lists MUST be
rechecked after every MAJOR or MINOR amendment.

**Version**: 1.0.0 | **Ratified**: 2026-08-15 | **Last Amended**: 2026-08-15
