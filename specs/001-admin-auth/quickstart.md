# Quickstart: Validating Admin Authentication & Application Foundation

**Feature**: `001-admin-auth` | **Date**: 2026-08-15

How to run and prove this feature end to end. Shapes and rules live in
[`contracts/`](./contracts/) and [`data-model.md`](./data-model.md) — this file does not repeat them.

---

## Prerequisites

| Requirement                    | Notes                                                                                  |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| Node with npm 11.16.0          | The project pins `packageManager`. **Use npm, not Bun**, despite the global preference |
| The backend running locally    | `Laravel-Multitenancy-Ecommerce-Single-DB`, reachable at `http://localhost:8000`       |
| A seeded administrator         | Known identity and password, `is_active = 1`, `blocked = 0`                            |
| Mail configured on the backend | Only needed for the password-recovery walkthrough                                      |

> **Do not exhaust sign-in attempts on an account you need.** Three consecutive failures block it
> permanently (N3) and only another administrator can clear it. Use a disposable account for the
> failure scenarios below.

---

## Setup

```bash
npm install
```

Point the app at the backend in `src/environments/environment.ts`:

```
apiBaseUrl: 'http://localhost:8000/api/admin/v1'
```

---

## Automated checks

Run all three before considering the feature done.

```bash
npm test
```

```bash
npm run build
```

```bash
npm run gen:types:check
```

Expected: tests pass, the production build succeeds within the raised budgets (700 kB warning /
1.5 MB error), and the generated-type drift check reports no drift. A drift failure means the backend
changed — re-run `npm run gen:types` and commit the result; never hand-edit the generated files.

---

## Running the app

```bash
npm start
```

Visit `http://localhost:4200`. You should be redirected to `/auth/login`.

---

## Validation walkthrough

Each scenario names the requirement it proves. Together they cover all six user stories.

### A. Sign in and out (US1)

1. Visit `/dashboard` while signed out → redirected to `/auth/login?returnUrl=/dashboard`.
2. Sign in with a valid identity → land on `/dashboard`, not the default, proving `returnUrl` (FR-009).
3. Confirm the header shows your name and the sidebar shows only permitted entries (FR-039).
4. Navigate to `/auth/login` while signed in → redirected to `/dashboard` (FR-008).
5. Sign out → returned to sign-in; revisiting `/dashboard` redirects again (FR-010).

Repeat step 2 with a username and with a phone number — one field accepts all three (FR-001).

### B. Sign-in refusals (US1) — use a disposable account

| Do this                    | Expect                                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------------- |
| Wrong password             | Generic invalid-credentials message                                                       |
| Unknown identity           | **The same message, character for character** (FR-002)                                    |
| Submit empty               | Field-level validation, no request sent                                                   |
| Fail twice                 | A warning that one more failure will block the account (FR-007)                           |
| Fail a third time          | Blocked message directing you to another administrator — **not** "try later" (FR-003, N3) |
| Submit 6 times in a minute | Cooldown with a countdown; submit disabled (FR-005)                                       |
| Deactivated account        | Distinct inactive message (FR-004)                                                        |

### C. Session continuity (US2)

1. Signed in, reload the browser → still signed in, identity intact. Confirm in the network panel
   that `GET /auth/get-info` fired and identity was **not** read from storage (FR-011, N6).
2. In devtools, corrupt the stored credential and reload → silently returned to sign-in, no error
   toast (FR-011).
3. Expire the credential server-side, then trigger several requests at once → exactly **one**
   `refresh-token` call, every request replayed once (FR-013, FR-014).
4. Visit a URL for a non-existent record → not-found state, **still signed in** (FR-016).
5. With a restricted account, trigger a permission refusal → toast, **still signed in** (FR-016).

### D. Password recovery (US3)

1. `/auth/forgot-password`, submit a real email → advance to the code step.
2. Repeat with an address that has no account → **identical** response and the same advance (FR-020).
3. Resend the code → confirmed (returns `201`, N5).
4. Enter a wrong code → invalid-code message, stay on the step.
5. Enter the correct code → advance to the password step.
6. Reload here → **returned to step 1**; the code is gone (FR-024, R8).
7. Redo through step 5, enter a weak password → each unmet rule listed individually (FR-025).
8. Enter a compliant password and confirmation → success; sign in with it.

Confirm throughout that no URL ever contains the code (FR-023).

### E. Profile and password (US4)

1. `/profile` shows current details (FR-027).
2. Clear `name` → required error. Enter a 3-character name → minimum-length error.
3. Enter a phone without `+` and country digits → format error naming the expected shape (FR-030).
4. Use another administrator's username → conflict reported **on the username field** (FR-029).
5. Choose an image over 5 MB → rejected **before** any upload begins (FR-031). Check the network
   panel: no request was made.
6. Edit a field, navigate away → unsaved-changes prompt (FR-033).
7. Save with an avatar → request is multipart; changes persist across reload (N8).
8. Change password with a wrong current password → error **on the current-password field** (FR-032).
9. Change it correctly → the old password no longer signs you in.

### F. Devices and closure (US6)

1. `/profile/devices` with none registered → empty state with a register action (FR-034).
2. Register this browser → confirmed; count increases; browser reported as registered.
3. **Inspect the rendered DOM — no token value appears anywhere, whole or truncated** (FR-034).
4. Open account closure → the confirm button is disabled.
5. Type a near-miss of your username → still disabled (FR-035).
6. Type it exactly → enabled. **Only in a disposable environment**, confirm → signed out, account
   closed.

### G. Shell, appearance and language (US5)

1. Confirm protected pages render inside the shell and auth pages do not (FR-041, FR-042).
2. Toggle each presentation option → applies immediately; survives reload (FR-044a).
3. Switch to Arabic → all copy Arabic, layout mirrored, `dir="rtl"` on the document (FR-045).
4. **Re-run walkthroughs A and D entirely in Arabic** — field alignment, icon direction and the code
   entry must all read correctly (SC-009).
5. Narrow to mobile width → sidebar collapses, navigation still reachable (FR-047).
6. Visit `/nonsense` → not-found page (FR-049).
7. With a restricted account, visit a page you cannot access → not-permitted page (FR-039).

### H. Cross-cutting invariants

1. In the network panel, inspect **every** request across the walkthroughs — none carries
   `X-Tenant-ID` (FR-058, SC-013). This is also asserted by an automated contract test.
2. Tab through sign-in, recovery and profile without a mouse — every control reachable, focus always
   visible (FR-050, SC-010).
3. Toggle dark appearance and re-check contrast on body text and chips (SC-009).

The shared `app-auth-submit-button` gives sign-in, code verification and password recovery the
same full-width Tagus control and centered label as the Tenant Dashboard. The component supplies
the layout on direct auth loads, before the dashboard stylesheet arrives. The Chrome preview
applied the change to an existing login build and checked mobile and desktop widths, English and
Arabic, both themes, and both dashboard stylesheet states.

---

## Done when

- [ ] `npm test`, `npm run build`, `npm run gen:types:check` all pass
- [ ] Walkthroughs A–H complete against a live backend
- [ ] All 13 operations exercised at least once (SC-002)
- [ ] Every screen verified in light, dark, English and Arabic RTL, at mobile and desktop (SC-009)
- [ ] No `X-Tenant-ID` on any request (SC-013)
- [ ] No device token rendered anywhere (FR-034)
- [ ] Initial bundle within budget (SC-014)
