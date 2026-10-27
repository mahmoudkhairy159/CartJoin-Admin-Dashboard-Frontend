# Cross-artefact analysis: Geo / Areas

Run before implementation, over `spec.md`, `plan.md`, `research.md`, `data-model.md`,
`contracts/geo-api.md` and `tasks.md`.

## Requirement → task coverage

| Requirements                                          | Covered by  |
| ----------------------------------------------------- | ----------- |
| FR-001 – FR-012 (management, all levels)              | T022 – T030 |
| FR-013 – FR-018 (level specifics)                     | T023 – T030 |
| FR-019 – FR-024 (cascade picker)                      | T019, T021  |
| FR-025 – FR-029 (consuming screens)                   | T031 – T034 |
| FR-030 (navigation)                                   | T027        |
| FR-031 – FR-034 (i18n, RTL, responsive, error policy) | T028, T039  |
| FR-035 – FR-037 (platform prerequisites)              | T001 – T012 |

No requirement is unclaimed; no task is unmotivated.

## Success criteria → verification

| Criterion                                                        | Verified by                                                               |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------- |
| SC-001 create country→state→city under 3 min                     | T039 manual walkthrough                                                   |
| SC-002 all stored attributes visible, all writable ones editable | T024–T030 specs; `data-model.md` field-by-field justification             |
| SC-003 ≤1 geography request per parent level per view            | T019 cache spec; T032–T033 assert names come from the payload             |
| SC-004 zero cross-parent cities                                  | T009 (backend 422) + T030 (client-side refusal)                           |
| SC-005 delete shows child counts                                 | T022 spec                                                                 |
| SC-006 nine screens in light/dark/RTL/375px                      | T039                                                                      |
| SC-007 view-only operator sees no write affordance               | list/form/detail specs assert `*appHasPermission` gating                  |
| SC-008 both languages complete                                   | T028 plus a key-parity assertion in the i18n spec                         |
| SC-009 cold-loaded filtered URL reproduces chips                 | list specs; `FilterBarComponent` already resolves entity chip labels cold |

## Inconsistencies found and resolved

1. **`spec.md` FR-023 said "explicit page size"; `research.md` R3 said the default is 10.** Both
   are right; `contracts/geo-api.md` now states the concrete default (100) so the service spec has
   something to assert.
2. **`tasks.md` originally lacked a task for the two recorded deviations.** Added as T041 —
   otherwise the deviation from `frontend-implementation-plan.md:629` would live only in this
   feature's folder, where the next feature would not find it.
3. **The feature doc rename was implied but untasked.** Added as T040 including the two inbound
   links, so no dangling reference survives.
4. **`data-model.md` initially gave `CountryListItem` the coordinate fields.** Corrected against
   `research.md` R2: the index column select omits them, so they belong only on the detail type.
   Declaring them on the list type would have invited a component to render permanent nulls.

## Constitution check

No violation. The one new visual element (the cascade picker) is composed from existing Tagus-based
primitives rather than styled from scratch, so Principle III's "one-off pattern requires written
rationale" clause is not triggered.

## Residual risk carried into implementation

- The three parent-scoped read routes stay unwired. If a future screen needs the full child-row
  shape, it will use them; the services carry a comment pointing here.
- Child counts in the delete dialog are best-effort. There is no impact-preview endpoint and asking
  for one is recorded as a backend follow-up, not built.
