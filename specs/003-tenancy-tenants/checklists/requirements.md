# Specification Quality Checklist: Tenancy — Tenants

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-08-21
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain — **both resolved (D-001, D-002)**
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Validation Notes

**Iteration 1 — issues found and corrected:**

1. _Implementation leakage_: early drafts of FR-025, FR-026, FR-038, FR-045 and FR-049 named HTTP verbs, JSON field names and multipart content types. Rewritten to state the observable obligation ("submitted in the platform's numeric boolean form", "sent in a form the platform can parse as a file upload", "interpreted as the platform's status name rather than a numeric code"). The residual reference to a verb in **OPEN-3** is deliberate — it states a constraint to be resolved against the platform contract in planning, not a chosen technology.
2. _Untestable requirement_: an initial "lists are sortable" requirement was removed after verifying the platform's tenant list controller accepts no sort instruction. Recorded as **A-001** and made testable in the negative as FR-013 rather than silently dropped.
3. _Unbounded scope_: added FR-013, FR-018, FR-022, FR-055, FR-065 and FR-067 so the exclusions (no sorting, no trading-hours/owners panel on detail, no slug field, no import progress, no tenant identifier or header, no gating on unimplemented permissions) are testable rather than implicit.
4. _Reused-limit hazard_: FR-024 was strengthened to forbid reusing the administrator avatar size limit, since the tenant logo limit is materially larger. Recorded as **A-004**.
5. _Missing edge cases_: added the out-of-range page case, the missing-locale-name case, the concurrent-edit case, the all-days-closed case, the empty-owner-selection case, the other-operator's-job case, and the poll-budget-exhausted case.
6. _Design requirement was not testable_: the originating instruction ("all UI ported from the template, no invented design") was restated as FR-056–FR-058 and SC-011 so conformance can actually be checked, with the source recorded as **A-011**.
7. _Destructive-by-default screens_: Stories 4 and 5 were rewritten to make the missing read path a user-visible obligation rather than a silent gap, and escalated as a blocking `[NEEDS CLARIFICATION]`.

**Iteration 2**: re-validated all items above; all pass except the two `[NEEDS CLARIFICATION]` markers, which were genuine product decisions rather than defects in the specification and were put to the user for resolution.

**Iteration 3 — clarifications resolved, spec updated:**

1. **D-001 — trading hours and owners deferred.** User Stories 4 and 5 were removed from scope and restated as deferred with their rationale. The thirteen requirements that described them were replaced by FR-035 and FR-036, which state the exclusion in the _negative_ so it is testable and the screens cannot reappear by accident; FR-037–FR-047 are held as reserved placeholders so numbering stays stable when the stories return. Dependent text updated: FR-002, FR-003, FR-019, FR-057, Story 7 narrative and its scenario 2, the Key Entities, SC-008, SC-015, A-002, A-012, and the affected edge cases. OPEN-4 marked dormant rather than deleted, so it is not rediscovered later.
2. **D-002 — deletion requires a typed name.** FR-030 rewritten to require an exact typed-name match with the accept control disabled until it matches, plus an explicit irreversible-and-unguarded warning. FR-063 and FR-057 updated to match. Story 2 gained three acceptance scenarios covering the match, the mismatch, and the disabled state (its remaining scenario renumbered), and two edge cases were added for near-matches and single-locale names.
3. Re-validated the full checklist after both changes; all sixteen items pass.

**Iteration 4 — amended by `/speckit-plan` Phase 0 verification:**

1. **FR-012 and FR-014 amended (research finding R-001).** Reading `TenantController::indexSelected()` together with `BaseController:117` and the repository's `applyQueryOptions()` showed the tenant list query selects only `id, code, image, type, is_active, created_at` — so the `email`, `phone` and `updated_at` keys its resource emits are `null` on every row. Both requirements named phone and email as list columns. Amended to drop those columns and show them on the detail screen; Story 1's narrative and first acceptance scenario updated to match, with a note that search still matches both fields server-side. Raised as **OPEN-5**.
2. **OPEN-3 closed (research finding R-003).** The shared write layer already implements `_method: 'PUT'` method spoofing for image-carrying updates, and the administration slice already uses it. No new mechanism needed.
3. Re-validated the full checklist after both amendments; all sixteen items still pass.

## Notes

- Both blocking decisions are recorded in the spec's **Resolved Decisions** section as **D-001** and **D-002**, each with the follow-up to raise with the platform team.
- Two non-blocking items remain in **Open Items**: **OPEN-3** (the mechanism for an update submission carrying a logo — a technical resolution owned by `/speckit-plan`, shared with the administration slice and best resolved once for both) and **OPEN-4** (trading-hours range validation — dormant until D-001's read path lands). Neither blocks planning.
- Spec is ready for `/speckit-plan`.
