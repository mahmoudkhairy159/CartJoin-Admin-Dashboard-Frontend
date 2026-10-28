# Design Spec — CartJoin Admin Dashboard

The enforceable visual contract. Derived from what the app already does at its best
(Tagus-derived tokens in `src/styles/_tokens.scss`, the shared field-grid forms, the
section-card pattern) and codified where practice drifted. Values are expressed once — as
SCSS/CSS custom properties — never as repeated literals.

Stack facts: Angular 22 standalone, Angular Material 22 (M3 tokens), custom SCSS (Tagus
port), Remix Icon, @fontsource (Public Sans / Fraunces display / IBM Plex Mono / IBM Plex
Sans Arabic), EN + AR (RTL), light + dark, evergreen browsers.

## 1. Color roles

Defined in `src/styles/_tokens.scss` (light values + `body.dark-theme` overrides). Use the
semantic role, never a literal. Brand primary is `--heraBlueColor` (#3454d1; #a5b4fc in
dark). Roles: `--appSurfaceColor`, `--appElevatedSurfaceColor`, `--appMutedSurfaceColor`,
`--appControlSurfaceColor`, `--appBorderColor`, `--appHeadingColor`, `--paragraphColor`,
`--appPositiveColor` (+`Soft` tint), `--appWarningColor`(+Tint), `--appNegativeColor`,
`--appInfoColor`, `--appNeutralSoftColor`, plus Tagus literals for legacy sheets only.
Contrast: role values are WCAG-verified pairs (see token file comments). Soft tints are
10–16% mixes of the role colour and always pair with the role as text.

## 2. Spacing

Scale: **4, 8, 12, 16, 20, 24, 32, 48** (the app's long-standing rhythm adds 20 for card
bodies and 14 for toolbar gaps — both allowed). Component gaps: form grids `18px 20px`,
toolbars `12px 14px`, section bodies `20px`, stacked sections `20px`. No other free-standing
padding/margin values in new code.

## 3. Radius

Consolidate to: **sm 6** (chips, small badges) · **md 8** (inputs, buttons, inner elements) ·
**lg 10–12** (cards, section cards, popups — pick 12 for popups, 10–12 for cards as today) ·
**30px pill** (segmented controls, action pills) · **50%** (avatar/round). Legacy 5px/20px
values migrate opportunistically; do not introduce new ones.

## 4. Elevation

Borders first (1px `--appBorderColor`). Three shadows only: card (none/soft surface),
dropdown (`0 4px 45px rgba(0,0,0,.14)` popups, `0 8px 24px` time panel), modal (M3 dialog
token). Never stack a shadow on a bordered card.

## 5. Typography

One family: Public Sans (`--fontFamily`); Fraunces for display headings
(`--headingFontFamily`); IBM Plex Mono for IDs/codes. Scale: **11** (micro labels, calendar
header) · **12** (hints, captions, meta) · **13** (dense UI, table secondary) · **14 body** ·
**15** (section titles) · **16** (emphasis) · **20** (KPI values) · **24** (page display).
`font-variant-numeric: tabular-nums` on figures. Arabic swaps to IBM Plex Sans Arabic
automatically via the font stack.

## 6. Forms (the strictest section)

- **One visible label per field.** `mat-label` inside `mat-form-field`, or an external
  caption for controls that can't carry one (static fields, pickers with internal labels).
  Never both.
- Field grids: `.coupon-form__grid`-style CSS grids — 4-col default, 3-col basics, 2-col
  pairs — collapsing 2 @1100px, 1 @640px. **Modifiers must redeclare their own responsive
  steps** (a bare `repeat(3)` override kills the base grid's media queries — the coupon
  mobile bug). Conditional fields reflow inside their section; never render placeholder
  columns.
- Errors: `role="alert"` paragraph under the field, wired through `fieldError`; 422s map via
  `VALIDATION_ALIASES` onto the matching picker half.
- Hints: one quiet 12px line under the field, full width. Hint copy is a sentence, not an
  imperative that reads like an error.

## 7. Schedule fields (date/time)

Always `app-date-field` + `app-time-field` pairs (`*_date` / `*_time` controls), pairs
adjacent in one even row. Validation: shared `scheduleOrderValidator({ allowEqual? })`.
Payload: `toBackendDateTime` / `toInputDateTimeParts` from `@shared/utils/date-time-parts`
(ISO-8601 UTC on the wire). Never `datetime-local` inputs.

## 8. Stat cards / KPI tiles

`app-stat-card`: label + value + icon share one row (text block `min-width: 0`); **the hint
runs full width below** — never beside the icon. Optional label (pass `''` when the
containing tile already has a heading). Tone colours value + icon well from status tokens.

## 9. States (every screen, every list)

Loading = `app-loading-block`/skeleton; empty = `app-empty-state` (icon + title + optional
body); error = `app-error-state` with retry; forbidden = `/forbidden` via guard; 422 =
field-mapped messages. Popups share the Tagus treatment: datepicker per
`_ui-kit.scss` `.mat-datepicker-content`, time panel per `time-field` (menu-token surface).

## 10. Motion & accessibility

`--app-motion-duration/ease` only; `prefers-reduced-motion` honoured (including hover
transforms). Focus: 2px `--heraBlueColor` outline, offset 2px; text-entry surfaces use the
container treatment instead. ARIA: single label, `role=alert` on errors, `aria-pressed` on
segments, `aria-live` on async status. RTL: logical properties only; bdi/isolate user content.
