# Feature Specification: Admin Authentication & Application Foundation

**Feature Branch**: `001-admin-auth`

**Created**: 2026-08-15

**Status**: Draft

**Input**: User description: "admin-auth — Platform Admin authentication surface plus its enabling foundation (master-plan Phases 0–3) for the Angular 22 zoneless admin dashboard. Covers all 13 endpoints in the Postman "Auth" folder against the admin-api guard: login, logout, refresh-token, get-info, update-info, me/change-password, me/update-fcm-token, me/get-fcm-token, DELETE me/account, forgot-password, resend-otp-code, verify-otp-code, reset-password. Includes Phase 0 project setup, Phase 1 core infrastructure, Phase 2 layout and design system, and Phase 3 the auth feature itself. Design ported from the Tagus template. Feature modules (Phases 4–13) are out of scope; the dashboard route is a placeholder that only proves the shell and guards."

## Clarifications

### Session 2026-08-15

- Q: Should the UI expose "close my own account", and how strong should the confirmation be? → A: Expose it, gated behind a type-to-confirm dialog requiring the administrator to type their own username before the destructive action is enabled.
- Q: What should the registered-devices view display, given only opaque token strings are available? → A: Show the count of registered devices and whether this browser is currently registered, plus a register action. Never render token strings, which are secrets.
- Q: Does the full theme customizer panel ship in this feature, or just appearance + language? → A: Full customizer panel now — appearance, sidebar style, header style, right-sidebar, hide-sidebar, card border, card radius, and RTL — all persisted.
- Q: What licence and visibility assumption should the design port proceed under? → A: Repository stays private under a standard Regular Licence. Port markup and styles as first-party code; never commit the template source tree or its demo media. This closes the master plan's OPEN-7.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Sign in to the admin dashboard (Priority: P1)

A platform administrator opens the dashboard, enters their identity (email, username, or phone) and
password, and lands on the dashboard with their name, role, and permitted navigation visible. If
they were deep-linked to a protected page before signing in, they arrive at that page instead of
the default landing page.

**Why this priority**: Nothing else in the product is reachable without it. This is the minimum
viable slice — an administrator who can sign in and sign out has a usable, demonstrable product.

**Independent Test**: Point the application at a running backend, sign in with valid credentials,
confirm arrival at the dashboard with the correct identity displayed, then sign out and confirm
return to the sign-in screen with the session cleared.

**Acceptance Scenarios**:

1. **Given** a valid, active, unblocked account, **When** the administrator submits their identity
   and password, **Then** they are signed in and taken to the dashboard.
2. **Given** an administrator entered an email, username, or phone number in the identity field,
   **When** they submit, **Then** all three forms are accepted by the same single field.
3. **Given** an incorrect password, **When** the administrator submits, **Then** a generic
   "invalid credentials" message is shown that does not reveal whether the account exists.
4. **Given** an unknown identity, **When** the administrator submits, **Then** the message is
   identical to the incorrect-password message.
5. **Given** the administrator was sent to a protected page while signed out, **When** they
   successfully sign in, **Then** they arrive at that originally requested page.
6. **Given** a signed-in administrator, **When** they sign out, **Then** the stored session is
   cleared and returning to a protected page sends them back to sign-in.
7. **Given** an already signed-in administrator, **When** they navigate to the sign-in screen,
   **Then** they are redirected to the dashboard rather than shown the form again.

---

### User Story 2 - Stay signed in without interruption (Priority: P1)

An administrator working a long shift is not unexpectedly logged out. Reloading the browser keeps
them signed in. Their access is renewed silently in the background. Permission and not-found errors
never eject them from the application.

**Why this priority**: An authentication surface that drops the session on reload or on any
incidental error is unusable for daily operational work, and every later feature inherits this
behavior.

**Independent Test**: Sign in, reload the page, and confirm the session and identity survive.
Trigger a permission-denied and a not-found response and confirm the administrator remains signed
in. Simulate an expired session and confirm exactly one renewal is attempted before the request is
replayed.

**Acceptance Scenarios**:

1. **Given** a signed-in administrator, **When** they reload the browser, **Then** they remain
   signed in and their identity, role, and permissions are restored without re-entering credentials.
2. **Given** an active session nearing expiry, **When** the renewal moment arrives while the tab is
   in use, **Then** access is renewed silently with no visible interruption.
3. **Given** an expired session, **When** any request is made, **Then** exactly one renewal is
   attempted and the original request is retried once before the administrator is signed out.
4. **Given** several requests fail simultaneously because the session expired, **When** renewal
   runs, **Then** only one renewal occurs and all waiting requests are replayed after it.
5. **Given** renewal fails, **When** the retry is exhausted, **Then** the session is cleared and the
   administrator is returned to sign-in with the page they were on preserved as the return target.
6. **Given** the administrator lacks permission for an action, **When** the request is refused,
   **Then** a permission message is shown and they remain signed in.
7. **Given** a record does not exist or is out of scope, **When** the request is refused, **Then** a
   not-found state is shown, they remain signed in, and nothing implies the record exists elsewhere.
8. **Given** a stored session that is no longer valid, **When** the application starts, **Then** the
   stale session is discarded and the administrator is taken to sign-in.

---

### User Story 3 - Recover access to a forgotten password (Priority: P2)

An administrator who cannot remember their password requests a recovery code by email, enters the
code, chooses a new password, and signs in with it. They can request a fresh code if the first does
not arrive.

**Why this priority**: Without self-service recovery, a forgotten password requires another
administrator to intervene. Valuable, but the product is usable without it.

**Independent Test**: Run the three-step recovery flow end to end against a running backend and
confirm the new password works at sign-in, and that an unknown email produces the same response as
a known one.

**Acceptance Scenarios**:

1. **Given** an administrator on the sign-in screen, **When** they choose "forgot password" and
   submit their email, **Then** they are told a code has been sent and are moved to the code entry
   step.
2. **Given** an email address with no matching account, **When** it is submitted, **Then** the
   response is indistinguishable from the response for a real account — no message ever states that
   an account does or does not exist.
3. **Given** the administrator is on the code entry step, **When** they request a new code, **Then**
   a fresh code is sent and they are told so.
4. **Given** an incorrect or expired code, **When** it is submitted, **Then** an "invalid code"
   message is shown and they may retry or request a new code.
5. **Given** a correct code, **When** it is submitted, **Then** they advance to the new-password
   step.
6. **Given** the new-password step, **When** a password not meeting the published policy is entered,
   **Then** the specific unmet rules are shown before submission is allowed.
7. **Given** a valid new password and confirmation, **When** submitted, **Then** the password is
   changed and the administrator is returned to sign-in able to use it.
8. **Given** the administrator leaves the recovery flow or reloads the page mid-flow, **When** they
   return, **Then** the in-progress code is not retained and they restart from the email step.

---

### User Story 4 - Manage my own profile and password (Priority: P2)

A signed-in administrator views their own account details, updates their name, username, email,
phone, date of birth, and avatar, and changes their password by proving the current one.

**Why this priority**: Routine self-service that removes administrative overhead, but the product
functions without it.

**Independent Test**: Open the profile screen, change each field and save, confirm the change
persists across reload, then change the password and confirm the old one no longer works.

**Acceptance Scenarios**:

1. **Given** a signed-in administrator, **When** they open their profile, **Then** their current
   details are displayed.
2. **Given** the profile form, **When** a required field is left empty or malformed, **Then** the
   specific field error is shown against that field.
3. **Given** a username or email already used by another account, **When** saved, **Then** the
   conflict is reported against the offending field, not as a generic failure.
4. **Given** a phone number not in international format, **When** saved, **Then** the expected
   format is shown against the phone field.
5. **Given** an avatar image, **When** it exceeds the published size limit or is an unsupported
   type, **Then** it is rejected before upload with a message naming the limit.
6. **Given** the change-password form, **When** the current password is wrong, **Then** an error is
   shown against the current-password field and the password is unchanged.
7. **Given** a new password failing the published policy, **When** entered, **Then** the unmet rules
   are shown before submission is allowed.
8. **Given** unsaved profile changes, **When** the administrator navigates away, **Then** they are
   warned and can cancel the navigation.

---

### User Story 5 - Work inside a consistent, themed, bilingual shell (Priority: P2)

Every screen sits in one application shell: a permission-filtered navigation sidebar, a header
showing the signed-in administrator, and a footer. The administrator can switch between light and
dark appearance and between English and Arabic, with Arabic laying out right-to-left. Their choices
persist across sessions.

**Why this priority**: The shell is the frame every later feature is built into, and the Arabic
requirement affects layout decisions that are expensive to retrofit.

**Independent Test**: Sign in and confirm the shell renders around a placeholder dashboard; toggle
appearance and language and confirm both persist across a reload; confirm navigation entries the
administrator lacks permission for are absent.

**Acceptance Scenarios**:

1. **Given** a signed-in administrator, **When** any protected page is shown, **Then** it renders
   inside the shell with sidebar, header, and footer.
2. **Given** the sign-in and recovery screens, **When** shown, **Then** they use a separate
   distraction-free layout with no sidebar or navigation.
3. **Given** an administrator whose role grants all permissions, **When** the sidebar renders,
   **Then** every navigation entry is available.
4. **Given** an administrator whose role grants a specific list of permissions, **When** the sidebar
   renders, **Then** only entries they are permitted to reach appear.
5. **Given** the administrator switches to dark appearance, **When** they reload, **Then** dark
   appearance is still applied.
   5a. **Given** the presentation settings panel, **When** the administrator changes any option,
   **Then** the change applies immediately without a reload and survives a subsequent reload.
6. **Given** the administrator switches to Arabic, **When** the page renders, **Then** all interface
   text is Arabic and the layout is mirrored right-to-left.
7. **Given** a narrow screen, **When** the shell renders, **Then** the sidebar collapses and remains
   reachable.
8. **Given** the administrator navigates to a URL with no matching page, **When** it resolves,
   **Then** a not-found page is shown inside the appropriate layout.
9. **Given** the administrator lacks permission for a page they navigate to directly, **When** the
   route resolves, **Then** they are shown a not-permitted page rather than an empty or broken one.

---

### User Story 6 - Manage notification devices and close my account (Priority: P3)

An administrator registers the current browser to receive push notifications, sees how many devices
are registered on their account and whether this browser is among them, and — if they choose —
closes their own account.

**Why this priority**: Completes the account-management surface. Notifications have no live
producer yet, and self-closure is rare and reversible only by another administrator.

**Independent Test**: Register the current browser, confirm the registered count increases and the
browser is reported as registered, then exercise account closure in a disposable environment and
confirm the session ends.

**Acceptance Scenarios**:

1. **Given** a signed-in administrator, **When** they register the current browser, **Then** the
   registration is confirmed and the browser is reported as registered.
2. **Given** registered devices exist, **When** the administrator opens the devices view, **Then**
   the number of registered devices is shown together with whether this browser is among them.
3. **Given** no registered devices, **When** the view opens, **Then** an explanatory empty state
   with a register action is shown rather than a blank area.
4. **Given** the devices view, **When** it renders, **Then** no device token value is displayed in
   any form, whole or partial.
5. **Given** the administrator chooses to close their account, **When** the confirmation dialog
   opens, **Then** the destructive action stays disabled until they type their own username exactly.
6. **Given** the typed value does not exactly match the administrator's username, **When** they
   attempt to proceed, **Then** the destructive action remains disabled and nothing is changed.
7. **Given** the typed username matches, **When** they confirm, **Then** the account is closed and
   they are signed out.
8. **Given** the account-closure dialog, **When** the administrator cancels or dismisses it,
   **Then** nothing is changed.

---

### Edge Cases

- **Repeated failed sign-in permanently blocks the account.** After the third consecutive failed
  password, the account is blocked and stays blocked until another administrator unblocks it — this
  is not a timed cooldown. The interface must warn before the threshold and, once blocked, must
  direct the administrator to contact another administrator rather than suggesting they wait.
- **Two different rate-limit refusals exist.** Sign-in and each recovery step are independently rate
  limited, and that refusal carries a wait duration in a different shape from the application's own
  refusals. Both must be recognized and presented as a cooldown with the wait period, with the
  submit action disabled until it elapses.
- **An inactive account authenticates but must not enter.** Correct credentials on a deactivated
  account are refused with a distinct message from both "invalid credentials" and "blocked".
- **Session renewal returns no identity.** Renewal yields new access only; restoring who the
  administrator is requires a separate lookup on application start.
- **Simultaneous expiry.** Several concurrent requests failing for expiry must trigger exactly one
  renewal, not one per request.
- **Recovery code is not a session.** Verifying a code grants no access by itself; the code must
  still be presented when setting the new password, and it must never appear in a shareable URL.
- **Abandoned recovery.** Reload or navigation away during recovery discards the in-progress code.
- **Success responses without a body.** Sign-out, password change, device registration, and account
  closure confirm with a message and no payload; the interface must treat these as successes, not as
  malformed responses.
- **Validation failures arrive in a different shape from other failures** and must still map onto
  the correct form fields.
- **Right-to-left regressions.** Every screen in this feature must be verified in Arabic, including
  form field alignment, icon direction, and the code-entry field.
- **Oversized or unsupported avatar.** Rejected locally before any upload is attempted.
- **Clock skew or a session already expired at load.** Discarded silently, with a clean route to
  sign-in and no error noise.

## Requirements _(mandatory)_

### Functional Requirements — Signing in and out

- **FR-001**: The system MUST accept a single identity field at sign-in that resolves an email
  address, a username, or a phone number, together with a password.
- **FR-002**: The system MUST present one identical, generic failure message for both an incorrect
  password and an unrecognized identity, revealing nothing about account existence.
- **FR-003**: The system MUST present a distinct message when the account is blocked, stating that
  the block is not self-clearing and that another administrator must remove it.
- **FR-004**: The system MUST present a distinct message when the account is inactive.
- **FR-005**: The system MUST present a cooldown message including the remaining wait when either
  form of rate-limit refusal occurs, and MUST disable submission until the wait elapses.
- **FR-006**: The system MUST map field-level validation failures onto the corresponding form
  fields, and MUST surface any unmapped failure as a form-level message.
- **FR-007**: The system MUST warn the administrator as they approach the failed-attempt threshold
  that further failures will block the account.
- **FR-008**: The system MUST redirect an already-authenticated administrator away from sign-in and
  recovery screens.
- **FR-009**: The system MUST capture the originally requested protected page when an unauthenticated
  visitor is diverted to sign-in, and MUST return them to it after a successful sign-in.
- **FR-010**: The system MUST clear all stored session state on sign-out and MUST make protected
  pages unreachable afterwards.

### Functional Requirements — Session continuity

- **FR-011**: The system MUST restore an administrator's session, identity, role, and permissions on
  application start without re-entering credentials, by re-fetching the current account rather than
  trusting stored identity data.
- **FR-012**: The system MUST renew access proactively before expiry while the tab is in use.
- **FR-013**: The system MUST, on an expiry-driven refusal, attempt renewal exactly once and replay
  the original request exactly once before giving up.
- **FR-014**: The system MUST ensure concurrent expiry-driven refusals share a single renewal and
  are all replayed once it completes.
- **FR-015**: The system MUST clear the session and route to sign-in when renewal fails, preserving
  the current page as the return target.
- **FR-016**: The system MUST NOT sign the administrator out in response to a permission refusal or
  a not-found response.
- **FR-017**: The system MUST confine all reading and writing of stored session material to a single
  designated component, with no other part of the application accessing browser storage directly.
- **FR-018**: The system MUST cancel any scheduled renewal when the session ends or the application
  is torn down.

### Functional Requirements — Password recovery

- **FR-019**: The system MUST provide a three-step recovery journey: request a code by email, submit
  the code, then set a new password.
- **FR-020**: The system MUST present an identical confirmation for a recovery request regardless of
  whether the email matches an account.
- **FR-021**: The system MUST allow requesting a replacement code from the code-entry step.
- **FR-022**: The system MUST report an incorrect or expired code without disclosing whether the
  email matched an account.
- **FR-023**: The system MUST carry the email and verified code forward to the final step without
  placing either in a shareable or bookmarkable location.
- **FR-024**: The system MUST discard any in-progress recovery code when the journey is abandoned or
  the application is reloaded.
- **FR-025**: The system MUST enforce the published password policy locally before submission on
  every password entry point, showing each unmet rule.
- **FR-026**: The system MUST require a matching confirmation entry whenever a new password is set.

### Functional Requirements — Profile and account

- **FR-027**: The system MUST display the signed-in administrator's own account details.
- **FR-028**: The system MUST allow updating name, username, email, phone number, date of birth, and
  avatar image, treating name, username, email, and phone as required.
- **FR-029**: The system MUST report uniqueness conflicts on username and email against the specific
  field.
- **FR-030**: The system MUST require the phone number in international format and state that format
  when it is not met.
- **FR-031**: The system MUST reject avatar images exceeding the published size limit or of an
  unsupported type before any upload is attempted, naming the limit in the message.
- **FR-032**: The system MUST require the current password when changing password, and MUST report an
  incorrect current password against that field.
- **FR-033**: The system MUST warn before discarding unsaved profile changes on navigation.
- **FR-034**: The system MUST allow registering the current browser for push notifications, and MUST
  report the number of devices registered on the account together with whether the current browser is
  among them, showing an explanatory empty state with a register action when there are none. The
  system MUST NOT display device token values in any form, whole or partial, as they are secrets.
- **FR-035**: The system MUST place account closure behind a type-to-confirm dialog in which the
  destructive action stays disabled until the administrator types their own username exactly, MUST
  state that closure is not self-reversible and requires another administrator to undo, and MUST end
  the session once closure completes.

### Functional Requirements — Authorization presentation

- **FR-036**: The system MUST treat a role marked as granting all permissions as granting every
  permission, including any not present in its listed permissions.
- **FR-037**: The system MUST treat a role with a specific permission list as granting exactly those
  permissions, and MUST grant nothing when the list is absent.
- **FR-038**: The system MUST match permission identifiers as whole opaque values and MUST NOT infer
  meaning by splitting or pattern-matching them.
- **FR-039**: The system MUST hide navigation entries and actions the administrator is not permitted
  to use, and MUST show a not-permitted page when such a page is reached directly.
- **FR-040**: The system MUST treat hidden or disabled controls as a convenience only, never as the
  enforcement point for access.

### Functional Requirements — Application shell and presentation

- **FR-041**: The system MUST render all protected pages inside one shell comprising navigation
  sidebar, header showing the signed-in administrator, and footer.
- **FR-042**: The system MUST render sign-in and recovery screens in a separate distraction-free
  layout containing no navigation.
- **FR-043**: The system MUST build the navigation from a single declarative definition filtered by
  permission, not from hand-maintained per-entry markup.
- **FR-044**: The system MUST offer light and dark appearance and MUST persist the choice across
  sessions.
- **FR-044a**: The system MUST provide a presentation settings panel offering, at minimum: light/dark
  appearance, sidebar light/dark, header light/dark, right-positioned sidebar, hidden sidebar, card
  border on/off, and card corner rounding on/off. Every option MUST persist across sessions and MUST
  apply immediately without a reload.
- **FR-045**: The system MUST offer English and Arabic, MUST mirror the layout right-to-left for
  Arabic, and MUST persist the choice across sessions.
- **FR-046**: The system MUST source all administrator-visible text from the translation layer, with
  no text embedded directly in screens.
- **FR-047**: The system MUST collapse the sidebar on narrow screens while keeping navigation
  reachable.
- **FR-048**: The system MUST provide loading, empty, error, and not-permitted presentations for
  every screen in this feature.
- **FR-049**: The system MUST provide a not-found page for unmatched addresses.
- **FR-050**: The system MUST make every interactive control operable by keyboard, with a visible
  focus indicator and an accessible label.
- **FR-051**: The system MUST show a global activity indicator while requests are in flight, and MUST
  allow background requests to opt out of it.

### Functional Requirements — Foundation and constraints

- **FR-052**: The system MUST be delivered as a browser-rendered application with no server-side
  rendering, since every page is behind a browser-held credential.
- **FR-053**: The system MUST load each functional area on demand rather than in the initial payload.
- **FR-054**: The system MUST route every server interaction through a single shared access layer,
  with no screen contacting the server directly.
- **FR-055**: The system MUST interpret both documented list-response shapes uniformly, and MUST
  tolerate success responses carrying no payload.
- **FR-056**: The system MUST determine failure handling from the response status rather than from
  any success indicator in the body, because not every failure body carries one.
- **FR-057**: The system MUST use only the generated permission identifiers and generated enumerated
  values, never literals written by hand.
- **FR-058**: The system MUST NOT send a tenant-selection header on any request.
- **FR-059**: The system MUST provide a placeholder dashboard sufficient to demonstrate the shell and
  the access rules, with no functional-area content.

### Key Entities

- **Administrator**: The signed-in platform operator. Identity (email, username, phone), display
  name, date of birth, avatar, activity state, blocked state, failed-attempt count, last sign-in
  time, and the role they hold.
- **Role**: The administrator's permission grant. Carries a name, an optional description, a grant
  mode that is either "all permissions" or "a specific list", and — when the latter — the list of
  permission identifiers.
- **Permission Identifier**: An opaque whole-string key drawn from the generated catalogue,
  referenced by navigation entries, pages, and actions.
- **Session**: The administrator's active access, its expiry horizon, and the scheduled renewal
  derived from it. Held in exactly one storage location.
- **Password Recovery Attempt**: The transient pairing of an email address with a recovery code,
  held only in memory for the duration of the recovery journey.
- **Registered Device**: A push-notification registration belonging to the administrator. The backend
  exposes only an opaque token per registration — no name, platform, or last-used date — so the only
  derivable facts are how many registrations exist and whether the current browser's token is among
  them. Tokens are treated as secrets and never displayed.
- **Appearance Preference**: Light or dark, plus the shell display options, persisted per browser.
- **Language Preference**: English or Arabic, determining interface text and layout direction,
  persisted per browser.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: An administrator with valid credentials reaches the dashboard in under 10 seconds from
  a cold page load, in 3 interactions or fewer.
- **SC-002**: 100% of the 13 authentication and account operations in scope are reachable and
  complete successfully against a live backend.
- **SC-003**: Every documented sign-in refusal — invalid credentials, blocked, inactive, rate
  limited, invalid input — produces a distinct, actionable message, verified as 5 of 5.
- **SC-004**: Reloading the browser during an active session preserves the session in 100% of
  attempts, with no re-entry of credentials.
- **SC-005**: A session is renewed silently before expiry with zero visible interruption in 100% of
  observed renewals, and a lapsed session triggers exactly one renewal and one retry.
- **SC-006**: Permission refusals and not-found responses eject the administrator from the
  application 0% of the time.
- **SC-007**: An administrator completes password recovery end to end in under 3 minutes, excluding
  email delivery time.
- **SC-008**: No message anywhere in sign-in or recovery discloses whether an account exists —
  verified as 0 disclosures across all identity-related paths.
- **SC-009**: Every screen in this feature renders correctly in light appearance, dark appearance,
  English, and Arabic right-to-left, at mobile and desktop widths — 100% of screen/mode combinations
  pass visual review.
- **SC-010**: Every screen in this feature is fully operable by keyboard alone, with a visible focus
  indicator at every step.
- **SC-011**: An administrator restricted to a specific permission list sees only permitted
  navigation entries and actions — 0 permitted-only entries leak into a restricted view.
- **SC-012**: The automated test suite and a production build both complete successfully, and the
  generated-code drift check reports no drift.
- **SC-013**: No request issued anywhere in the application carries a tenant-selection header —
  verified as 0 occurrences.
- **SC-014**: The initial payload stays within the project's declared budget — warning at 700 kB,
  failure at 1.5 MB — and the build fails rather than warns when the failure threshold is crossed.
  Each functional area is fetched only when first visited.

## External Contract Constraints _(verified against backend source, 2026-08-15)_

These were confirmed by reading backend source and **supersede** the backend's prose documentation
and the master plan where they disagree. They are external facts this feature must accommodate, not
design choices.

| #       | Constraint                                                                                                                                                                                                                                                                                            | Verified in                                                |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **N1**  | Message-only success responses carry **no payload key** at all (sign-out, password change, device registration, account closure).                                                                                                                                                                     | `app/Traits/ApiResponseTrait.php`                          |
| **N2**  | Validation failures carry field errors, a message, and a status — but **no success indicator**. Failure handling must key off status.                                                                                                                                                                 | `Modules/BaseModule/App/Http/Requests/BaseFormRequest.php` |
| **N3**  | The failed-attempt threshold is **3**, and crossing it sets a **permanent block**, not a timed lockout. The backend's own "temporarily blocked" branch is unreachable because it requires the account not to be blocked. Blocked accounts require another administrator to clear them.                | `Modules/Auth/App/Services/Admin/AuthService.php`          |
| **N4**  | Sign-in and each recovery step are rate limited at the route level (5 per minute). That refusal is the framework's own shape — a bare message plus a wait-duration header — **not** the application envelope.                                                                                         | `Modules/Auth/routes/admin-api.php`                        |
| **N5**  | Code resend and code verification confirm with a **created** status, not the usual success status. Verification returns **no credential** — the code must be presented again when setting the new password.                                                                                           | `ResetPasswordController`, `ForgotPasswordController`      |
| **N6**  | Session renewal returns **new access only, no identity**. Restoring who the administrator is requires the separate current-account lookup.                                                                                                                                                            | `AuthService::refreshToken()`                              |
| **N7**  | The recovery request always confirms success, whether or not the email matches an account; there is deliberately no existence check.                                                                                                                                                                  | `ForgotPasswordController`, `ForgotPasswordRequest`        |
| **N8**  | Profile update requires name (min 6), username (min 6, unique), email (unique), and phone (**required**, international format `+` followed by 10–15 digits); date of birth is optional; avatar is a **file** (jpeg/png/jpg/svg, max 5 MB), so the submission is multipart when an avatar is included. | `AuthUpdateAdminRequest`                                   |
| **N9**  | The registered-device lookup returns a **flat list of token strings**, not structured device records.                                                                                                                                                                                                 | `AdminRepository::getFcmToken()`                           |
| **N10** | Password policy: minimum 8, maximum 256, requires lowercase **and** uppercase **and** a digit **and** a symbol, and requires a matching confirmation. Applies to both recovery and change-password.                                                                                                   | `AdminResetPasswordRequest`, `AdminChangePasswordRequest`  |
| **N11** | The expiry horizon returned at sign-in is the global token lifetime, currently 30 days, with a renewal window shorter than the token itself.                                                                                                                                                          | `AuthService::login()`, `config/jwt.php`                   |

Confirmed as already correct in the master plan: sign-in takes one identity field resolving email,
username, or phone; the role arrives nested on the administrator with grant mode as an integer
(1 = all, 2 = specific list) and the permission list as strings or absent; password change uses a
distinct current-password field; recovery uses a "code", not a one-time-password field name.

## Assumptions

- **Scope boundary**: This feature delivers the authentication surface plus the project setup, core
  access infrastructure, and application shell it depends on. No functional area (tenancy,
  marketplace, catalogue, commerce, finance, content, operations, analytics) is included; the
  dashboard exists only to prove the shell and the access rules.
- **Account closure is exposed**, because the operation was explicitly included in scope, and is
  gated by a type-to-confirm dialog (see FR-035). It self-deactivates the signed-in administrator and
  is reversible only by another administrator.
- **The full presentation settings panel is included** (appearance, sidebar and header style,
  sidebar position and visibility, card border and rounding, plus language/RTL), since the options
  are inexpensive to carry over from the design reference and administrators expect them.
- **Self-registration does not exist** on this surface. The design reference's registration link,
  social sign-in buttons, and "remember me" control are removed — no corresponding capability exists.
- **Push notifications have no producer yet.** Device registration is stored for future use; nothing
  is delivered today.
- **Supported languages are English and Arabic only.**
- **A single browser-held credential** is used for the one administrative surface. No other
  administrative surface's credentials, workspace selection, or tenant header is present anywhere.
- **The permission catalogue and enumerated values are generated from backend source** and are
  already committed; this feature consumes them and does not author them.
- **One backend origin per environment**, reachable directly from the browser.
- **The shorter-token recommendation is a backend concern** and does not block this feature; the
  renewal behavior specified here works regardless of the configured lifetime.
- **The design reference is used as a design source only** — its visual language is reproduced as
  first-party work; its source tree is not included in this repository.
- **The repository remains private under a standard Regular Licence.** Ported markup and styles are
  committed as first-party code; the template source tree, its demo photography, and its demo copy
  are not committed. If the repository is ever made public, the design port must be re-reviewed
  against the licence before publication.

## Dependencies

- A running backend exposing the administrative authentication surface, reachable from the browser.
- Email delivery configured on the backend, for password recovery to be testable end to end.
- The committed generated permission catalogue and enumerated values.
- A retained purchase record for the design reference, held outside this repository and referenced
  (not reproduced) in the design-system documentation.
