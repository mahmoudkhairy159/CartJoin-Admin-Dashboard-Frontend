# Specification Quality Checklist: Tenancy — Branches, Trading Hours & Owners

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-08-21
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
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

1. *Implementation leakage*: early drafts of FR-015, FR-023 and FR-052 named JSON field names, HTTP verbs and content types. Rewritten to state the observable obligation. References to "the platform's dedicated by-tenant source" and "the platform's dedicated tenant-option source" are intentional — they constrain planning to an existing platform capability without naming the transport.
2. *Untestable requirement*: an early "branches are sortable" requirement was removed after verifying the branch list controller passes filters and page size only. Recorded as **A-001**.
3. *Corrected 2026-08-22*: the earlier B-003 reading mistook `required|array` for `min:1`. The request accepts an empty array, so FR-044 and SC-009 now cover removal of the final owner.
4. *Silent data loss*: the branch phone and email are accepted on write but never returned (**B-001**). Rather than dropping the fields or rendering permanently empty ones, FR-028 requires a visible note on both fields so the operator knows the value cannot be reviewed. FR-015 and FR-018 keep them off the list and detail.
5. *Unbounded scope*: added FR-014 (no sortable columns), FR-022 (no tenant control on edit), FR-030 (no owning-tenant column on the by-tenant tab) and FR-063 (no tenant header) to make exclusions testable rather than implicit.
6. *Missing edge cases*: added the same-name-different-tenant case, the inclusive-coordinate-bounds case, the already-an-owner case, the deselect-everyone case, and the other-operator's-job case.

**Iteration 2**: re-validated all items; all pass.

**Iteration 3 — amended by `/speckit-plan` Phase 0 verification:**

1. **FR-008 amended (research finding R-111).** The branch list controller accepts five filter keys, but `TenantBranchFilter` implements only `search()` and `tenantId()` — and the platform's filter mechanism ignores any key with no matching method. `createdBetween`, `createdBy` and `updatedBy` are therefore accepted and silently discarded, so a request carrying them returns the unfiltered collection. FR-008 rewritten to the two filters that work, stated in the negative so the dead controls cannot reappear. Story 1's narrative, its scenario 3 and a new scenario 3a updated to match. Recorded as **B-004** and **OPEN-14**.
2. This also removed the date-range filter control from the plan, since there was no working filter to bind it to — the feature's new shared components dropped from three to two.
3. Re-validated the full checklist; all sixteen items still pass.

## Notes

- **D-003** retains the original false premise and records its 2026-08-22 correction: tenant show now eager-loads hours and owners, so both editors pre-fill while writes remain replace-all.
- B-001 and B-002 remain verified constraints; **B-003 is explicitly corrected** in the spec.
- Three open items (**OPEN-6**, **OPEN-7**, **OPEN-8**) are backend follow-ups. None blocks planning; each has a stated workaround already encoded as a requirement.
- Spec is ready for `/speckit-plan`.
