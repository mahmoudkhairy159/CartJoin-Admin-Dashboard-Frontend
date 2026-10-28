# Phase 0 Research: Admin Authentication & Application Foundation

**Feature**: `001-admin-auth` | **Date**: 2026-08-15

All Technical Context unknowns are resolved below. Each entry records the decision, why it was
chosen, and what was rejected. Version claims were verified against the npm registry on 2026-08-15;
repository claims were verified by reading the files named.

---

## R1 — Angular Material version

**Decision**: `@angular/material@^22.1.2` and `@angular/cdk@^22.1.2`, using the M3 `mat.theme()`
Sass API.

**Rationale**: The master plan (D4, §8.1) says "Angular Material 20+", written before Material 22
shipped. Material 22.1.2 is published and its peer range is
`@angular/core: ^22.0.0 || ^23.0.0`, matching the installed Angular 22.1. Material pins `@angular/cdk`
to an exact matching version (`22.1.2`), so the two must be upgraded together and must not drift.

**Alternatives rejected**: Material 20 — would force a downgrade of Angular or an unmet peer range,
for no benefit. Building a bespoke component layer — the design reference is Material-based, so
matching primitives is what makes the port faithful, and hand-rolling dialogs, form fields and
overlays is a large cost with worse accessibility.

**Correction to the master plan**: §8.1's "Angular Material 20+" should read 22.1.x.

---

## R2 — Runtime internationalization library

**Decision**: `@ngx-translate/core@^18` with `@ngx-translate/http-loader`, dictionaries served as
JSON from `public/i18n/en.json` and `public/i18n/ar.json`.

**Rationale**: Master plan D9 requires runtime locale switching rather than `@angular/localize`,
because administrators switch language in-session and build-time i18n would double every build.
ngx-translate v18 declares peers `@angular/core: >=18` and `rxjs: >=7`, satisfied by this project;
it is standalone-friendly and needs no NgModule. JSON dictionaries keep translation editable without
a rebuild and match the backend's `en`/`ar` pairing.

**Alternatives rejected**: `@angular/localize` — build-time only, conflicts with D9. A bespoke
signal-based translation service — plausible for two locales, but re-implements pluralization,
parameter interpolation, missing-key fallback and lazy dictionary loading that ngx-translate already
provides and tests.

**Constraint carried forward**: the translation layer owns all enum label copy. The generated
`<Enum>Labels` maps are humanized fallbacks only, because the backend `label()` methods return
translation keys rather than text.

---

## R3 — TypeScript strictness (gap found in the scaffold)

**Decision**: Enable `"strict": true` plus `noImplicitOverride`, `noUncheckedIndexedAccess`, and
Angular's `strictTemplates` and `strictInjectionParameters` in Phase 0, before any feature code is
written.

**Rationale**: **No `strict` flag exists in `tsconfig.json`, `tsconfig.app.json`, or
`tsconfig.spec.json`** — verified by grep. Without it `strictNullChecks` is off, so `null` and
`undefined` are assignable everywhere. Constitution Principle I bans `any` in exported signatures and
bans non-null assertions used to silence errors; both are unenforceable while strict mode is off, and
the nullable fields in this feature (`description`, `permissions`, `birth_date`, `from`/`to`) would
silently lose their nullability. Turning this on after code exists is far more expensive than
turning it on now against an empty `src/app`.

**Alternatives rejected**: Leaving strict off and relying on review — the constitution's typing rules
become unverifiable. Enabling it later in Phase 13 hardening — every file written in Phases 1–3 would
need revisiting.

---

## R4 — Removing server-side rendering

**Decision**: Delete `src/main.server.ts`, `src/server.ts`, `src/app/app.config.server.ts`,
`src/app/app.routes.server.ts`; remove `server`, `outputMode` and `ssr` from the build options; drop
`provideClientHydration()` from `app.config.ts`; uninstall `@angular/ssr`,
`@angular/platform-server`, `express`, `@types/express`; delete the `serve:ssr:*` npm script.

**Rationale**: Master plan D2. Every route sits behind a browser-held credential, so SSR provides no
search-visibility or first-paint benefit, and it actively complicates this feature — server-side
rendering has no access to `localStorage`, so every session read would need a platform guard. The
design reference itself guards each storage call for exactly this reason.

**Verified present**: all four files exist, `angular.json` carries `"outputMode": "server"` and an
`ssr.entry`, `app.config.ts` calls `provideClientHydration()`, and the `serve:ssr:*` script is in
`package.json`. Nothing else references them.

**Alternatives rejected**: Keeping SSR with platform guards — ongoing cost on every storage and
timer interaction for zero benefit on an authenticated-only surface.

---

## R5 — Session storage and token lifecycle

**Decision**: One credential in `localStorage` under a single key, reachable only through
`core/auth/token.storage.ts`. Renewal is scheduled with `setTimeout` at `expires_in_minutes − 2`,
registered against `DestroyRef` for teardown. Concurrent expiry-driven failures share one in-flight
renewal via a cached observable, and each original request is replayed at most once.

**Rationale**: Master plan §4.3 settles `localStorage` because the credential arrives in the response
body, not as a cookie, so it must be readable by script. Constitution FR-017 and Principle I require
exactly one module to touch storage. `setTimeout` over `setInterval` because renewal is a single
future event that must be rescheduled from each new expiry, and a stray interval in a zoneless
application is a silent leak. Single-flight sharing is what makes SC-005 ("exactly one renewal")
testable.

**Alternatives rejected**: `sessionStorage` — loses the session on tab close, contradicting FR-011.
An in-memory-only credential — same problem. A cookie-based session — the backend does not offer one.

**Backend constraint (N11, PREREQ-1)**: the token lifetime is 30 days while the renewal window is
14 days, so the renewal window closes before the token expires. The scheduling above works under
either configuration; shortening the lifetime remains a backend recommendation and does not block
this feature.

---

## R6 — Preference storage, kept separate from session storage

**Decision**: A distinct `core/preferences/preference.storage.ts` owns appearance, presentation
options and language, under a `ui.*` key namespace. It is separate from `token.storage.ts`.

**Rationale**: FR-017 confines _session material_ to one module. Appearance and language are not
session material and must survive sign-out, so routing them through the token store would either
leak them into session clearing or dilute that module's single responsibility. Two small,
single-purpose stores keep both rules honest.

**Alternatives rejected**: One shared storage helper — blurs the constitutional boundary and risks
wiping preferences on sign-out.

---

## R7 — Error mapping and the two rate-limit shapes

**Decision**: One `error.interceptor` maps every failure to an `ApiError` keyed on **HTTP status**,
never on a body field. It recognizes two distinct 429 bodies and reads the `Retry-After` header.

**Rationale**: Verified constraints N2 and N4. The validation failure body carries `errors`,
`message`, `statusCode` but **no `success` key**, so branching on `success` misclassifies every 422.
The route-level throttle returns the framework's own `{"message": "Too Many Attempts."}` with a
`Retry-After` header and none of the application envelope, so an envelope-shaped parser produces an
empty message. Both must degrade gracefully.

**Alternatives rejected**: Per-feature error handling — duplicates the policy and guarantees drift.
Trusting `success` — provably wrong for 422 and for throttle responses.

---

## R8 — Password recovery flow state

**Decision**: An in-memory, signal-backed `PasswordRecoveryStore` holds the email and the verified
code for the duration of the journey. The `verify-code` and `reset-password` routes are protected by
a guard that redirects to step one when the required state is absent. Nothing is written to storage
or to the URL.

**Rationale**: Verified constraint N5 — verification returns no credential, so the code must be
re-submitted when setting the new password. The code is a short-lived secret: placing it in the URL
would leak it into browser history, referrer headers and shareable links, and placing it in storage
would outlive the journey. FR-023 and FR-024 require exactly this, and the guard is what makes the
"reload discards the code" scenario deterministic rather than accidental.

**Alternatives rejected**: Query parameters — leaks the secret. `sessionStorage` — survives reload,
contradicting FR-024. A single mega-component with internal step state — makes each step
un-routable, un-deep-linkable and harder to test in isolation.

---

## R9 — Notifications for user feedback

**Decision**: A `ToastService` wrapping Material's `MatSnackBar`, paired with the CDK `LiveAnnouncer`
so messages are announced to assistive technology.

**Rationale**: Material is already a dependency (R1), so the snackbar costs nothing extra and
inherits the theme. FR-050 and SC-010 require the feature to be operable and perceivable without
sight, and a purely visual toast fails that; `LiveAnnouncer` is the CDK's supported mechanism.

**Alternatives rejected**: A third-party toast library — redundant weight against the bundle budget.
Snackbar alone without announcement — fails the accessibility criterion.

---

## R10 — Bundle budgets

**Decision**: Raise the initial budget to 700 kB warning / 1.5 MB error, and raise
`anyComponentStyle` to 8 kB warning / 16 kB error.

**Rationale**: The scaffold currently sets 500 kB / 1 MB initial and 4 kB / 8 kB per component style
— verified in `angular.json`. Master plan D10 and spec SC-014 set the initial figures. The
per-component style ceiling also needs raising because the ported design-reference component styles
(sidebar, form, layout shell) exceed 4 kB, and a build that fails on stylesheet size while the
initial bundle is well within budget is a false alarm that trains people to ignore budgets.

**Alternatives rejected**: Leaving budgets at defaults — the build would fail as soon as Material
lands, before any feature code exists.

---

## R11 — Testing approach

**Decision**: Vitest through `@angular/build:unit-test` with `TestBed` and
`provideHttpClientTesting`, in the jsdom environment already installed. No end-to-end runner in this
feature.

**Rationale**: Already configured — `vitest@^4`, `jsdom@^28`, and `tsconfig.spec.json` typed against
`vitest/globals`. Master plan D8 keeps Vitest and explicitly rejects porting the design reference's
Karma setup. `provideHttpClientTesting` is what makes the envelope, error-mapping and single-flight
renewal requirements assertable without a live backend.

**Deferred**: Playwright end-to-end coverage is listed in master plan §12.1 and Phase 13. Adding a
second runner inside this feature would enlarge it without improving confidence in the units that
carry the risk here.

---

## R12 — Design port and licensing

**Decision**: Port markup structure, Sass tokens and component patterns from the design reference
into this repository as first-party code. Do not add the template tree, its demo photography, or its
demo copy. Rebuild all stateful behavior with signals rather than copying it.

**Rationale**: Settled in the clarification session — the repository stays private under a standard
Regular Licence. The reference targets Angular 20 with zone.js, Material 20, and Karma, so its
behavioral code is not drop-in compatible with this zoneless Angular 22 project; only its design is
reusable. The navigation in particular is roughly 900 lines of hand-written markup in the reference
and is rebuilt here from a declarative definition (FR-043).

**Alternatives rejected**: Depending on the template as a package — not distributed that way, and the
licence does not permit redistributing its source. Copying its components verbatim — pulls in zone.js
assumptions and Karma-era patterns.

---

## Resolved: no remaining NEEDS CLARIFICATION

Every unknown in Technical Context is closed above. Two items are deliberately **deferred** rather
than unresolved, both consistent with the master plan's Phase 13:

| Deferred item                             | Why it is safe to defer                                                                                                                                          |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content-Security-Policy and XSS hardening | Master plan schedules security hardening for Phase 13. The credential-storage decision it mitigates is already made (R5) and does not change.                    |
| Observability (client logging, metrics)   | No requirement in the spec; adding a logging pipeline now would be speculative. The global error handler built in Phase 1 is the natural attachment point later. |
