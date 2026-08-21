# Specification Quality Checklist: Tenant Administration — Roles & Tenant Admins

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

1. *Implementation leakage*: early drafts of FR-012, FR-026, FR-029 and FR-036 named JSON field names, HTTP verbs and content types. Rewritten to state the observable obligation. FR-029's reference to "the paginated role listing filtered by tenant" is intentional — it records a verified constraint (**C-002**) that removes a choice from planning rather than making one.
2. *Untestable requirement*: an early "lists are sortable" requirement was removed after verifying neither controller accepts a sort parameter. Recorded as **A-001**.
3. *Missing correlation rule*: the first draft treated tenant and role as independent selectors. The platform requires a role to belong to the submitted tenant, so FR-027 and FR-028 were added along with three acceptance scenarios and an edge case covering the clear-on-tenant-change behaviour, plus **SC-002**.
4. *Intuition contradicting the platform*: an early draft gated deactivate on the edit permission, which reads naturally but is wrong — the platform gates it on delete. FR-003 was rewritten to require matching the platform exactly, with **C-008** recording why and an edge case making the inconsistency visible.
5. *Cross-tenant obligation with no data to satisfy it*: FR-008 requires an owning tenant on every role row, but the role representation omits it entirely (**C-007**). Rather than dropping the requirement or accepting a request per row, the constraint was recorded and the resolution mechanism assigned to `/speckit-plan`, with **SC-011** forbidding the per-row-request solution.
6. *Unbounded scope*: added FR-011 and FR-018 (no tenant control on role edit, no role export), FR-025 (no sortable columns), FR-043 (no owning-tenant column on the by-tenant tab) and FR-054 (no tenant header) to make exclusions testable.
7. *Missing edge cases*: added the tenant-with-no-roles case, the same-email-different-tenant case, the two-tenants-same-role-name case, the not-self-deleted restore case, and the unfiltered-role-options case.

**Iteration 2**: re-validated all items; all pass except one `[NEEDS CLARIFICATION]` on User Story 7, which was a genuine product decision rather than a specification defect and was put to the user.

**Iteration 3 — clarification resolved, spec updated:**

1. **D-004 — tenant-administrator export and import deferred.** Verified that the platform exposes `POST /export`, `POST /import` and `POST /import/validate` but none of the three corresponding status/download routes that Tenants and Tenant Branches both expose. User Story 7 restated as deferred with its rationale; FR-002 amended to drop the export and import permissions; FR-018a added to state the exclusion in the negative so the controls cannot reappear; **SC-014** added; **C-010** and **OPEN-12** updated to point at the decision.
2. Re-validated the full checklist; all sixteen items pass.

**Iteration 4 — amended by `/speckit-plan` Phase 0 verification:**

1. **A-001 reversed (research finding R-201).** `BaseController::handleIndex()` now passes `sortBy` and `sortDirection` to the service, validated against a default whitelist of identifier, creation date and last-update date, direction defaulting to newest-first. All four tenancy controllers delegate to it. The original assumption was read from source and was correct when written — the backend has changed since. A-001 rewritten and **FR-025** inverted from "no column may be sortable" to "exactly these three are sortable". Features 003 and 004 carry the same now-false assumption and are raised as **OPEN-15** rather than silently changed under this spec.
2. **C-007 sharpened and FR-008 redesigned (research finding R-203).** The spec recorded that the role *list* representation omits its owning tenant. Verification showed the *detail* representation omits it too, and that roles carry no tenant identifier either — so the owning tenant is unknowable from any role response, and no client-side derivation exists. FR-008 rewritten: the roles list now requires a tenant selection before rendering rows and names that tenant in the header, making scope unambiguous by construction. Story 1 gained two acceptance scenarios. Recorded as a Principle V deviation-in-mechanism in the plan's Constitution Check, with the stronger-outcome argument stated.
3. **FR-021 made concrete (same finding).** Administrator rows *do* carry a tenant identifier but no tenant object, so the requirement now names the mechanism: a session-cached tenant lookup shared across the screen, never a request per row.
4. Re-validated the full checklist after all three changes; all sixteen items still pass.

## Notes

- Nine verified contract constraints (**C-001** through **C-010**) are recorded in the spec and must not be re-litigated during planning. Four of them (**C-001**, **C-004**, **C-007**, **C-010**) are probable backend defects rather than deliberate design, and each has a matching open item.
- Four open items (**OPEN-9** through **OPEN-12**) are backend follow-ups. Only **OPEN-11** materially affects planning: FR-008 requires an owning tenant on every role row that the platform does not supply, and the resolution must not become a request per row.
- Spec is ready for `/speckit-plan`.
