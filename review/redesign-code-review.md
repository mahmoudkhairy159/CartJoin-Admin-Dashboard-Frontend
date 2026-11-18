# Redesign code review (2026-11-05)

Manual read-only review of the combined implementation by the requested reviewer agent. The `/code-review` command/skill is not installed in this session; this is the equivalent source-level review, not a claim that the unavailable command ran. No git commands, builds, development server, screenshots, or browser checks were used.

## Findings communicated during implementation

| Severity | Finding                                                                                                                      | Disposition                                                                                                                                                               |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1       | Filled destructive dialog buttons used `--appNegativeColor`, which becomes pale rose in dark mode, with white labels.        | Corrected by dialog owner to `--appDangerFillColor` plus `--appOnPrimaryColor`; verified confirm-dialog source and reported family updates.                               |
| P1       | Filled primary buttons hovered to bright `--aareRiverColor` with white labels, failing 4.5:1 text contrast.                  | Root added `--appAccentHoverFillColor` and repointed button hover fills; verified `_tables.scss` and token definition.                                                    |
| P2       | The shell backdrop mixed heading color; dark-mode headings are near-white, producing a light scrim.                          | Root switched to `--appScrimColor`; verified source.                                                                                                                      |
| P2       | Arabic entity labels on an English UI fell back to system fonts because the Latin stack omitted the self-hosted Arabic face. | Root added IBM Plex Sans Arabic after Public Sans; verified stack.                                                                                                        |
| P2       | `info-card` moved its rows class to the definition-list host, making old direct-child CSS rules miss the inner `dl > div`.   | Detail owner added matching selectors in `_entity-detail.scss`; verified desktop/mobile definitions.                                                                      |
| P2       | Old Bootstrap column widths remained inside the narrower main column after main/aside composition.                           | Detail owner added explicit single-column main-stack rules and full-width children; verified CSS.                                                                         |
| P2       | Some dialog Cancel actions could close while busy, bypassing the shell's disabled X/Escape.                                  | Dialog owner already corrected busy consumers during migration; re-read vendor-address HTML confirms disabled Cancel. No remaining demonstrated defect at that call site. |
| P2       | Empty moved-card wrappers contain whitespace, so CSS `:empty` does not reliably hide them and leaves extra grid gaps.        | Sent to detail owner for physical removal; check final disposition below.                                                                                                 |

## Preservation review

Independently compared all **44** templates in `review/detail-presentation-baseline.json` with the working source using whitespace-normalized interpolation counters and event/permission/tab/state expression counters. At the reviewed snapshot:

- Every original interpolation remained except 28 ID-label/value pairs moved into `app-technical-details [recordId]` (the shared component renders the same ID and label, with copy support).
- No original event-handler binding, `*appHasPermission`, tab-content identifier, or `@if`/`@case` expression was missing.
- No demonstrated entity-link destination, permission, or result-value change was found.
- Tooltip rendering occurs after Angular rendering, avoiding textContent changes during template checking. Existing bidi elements are preserved, fallback text stays readable, and tooltip text contains the full clipped label.
- Shell preserves native forms and projected submit boundaries; Material still owns focus trapping/return. Initial-focus logic picks first form field or safe Cancel for danger tone. Dirty input blocks backdrop closure; busy input also blocks Escape/close requests. Source review does not prove actual browser focus behavior.

These counters are evidence against deleted content, **not** proof of rendered visibility, responsive hierarchy, or no semantic changes after movement. Final extraction/migration must rerun preservation checks and Angular template validation.

## Remaining specification checks

At review time, the largest order/return templates had not yet been split into feature-local presentational children, and existing raw JSON (for example audit-log/payment) remained outside collapsed technical disclosures. These were sent to the detail owner as concrete specification gaps. They must be implemented or explicitly reported as incomplete, not described as fully satisfied.

Runtime verification remains limited: the focused Angular test command failed in esbuild before any tests executed because ancestor-directory access was denied. Earlier `ngc --noEmit` and targeted ESLint passed, but edits continued after those checks. The orchestrator must record the final gate outcomes honestly. No rendered light/dark/RTL, keyboard, mobile, touch, screenshot, or runtime-console claim is made.

## Final theme cascade review

A second source pass traced actual foreground/background pairs after the semantic literal sweep. Token contrast checks alone do not detect a component binding a text token as its fill. The following concrete cases were reported and corrected by the root agent (source rechecked):

- Selected language and tenant-scope items, tenant initials, avatar-field initials and auth brand mark: pale dark-mode brand text token used as a filled background beneath white text/glyphs. Repointed to the permanent accent fill.
- Native file-selector and circular form-button hover: bright success color beneath white labels/glyphs. Repointed to accent hover fill.
- Dark raised gray button: light body text token accidentally used as background below white text. Repointed to muted surface/heading pair.
- Dark notification/language/profile dropdown hover and legacy dialog title: `blackColor` now resolves near-white in dark mode; using it as a surface made white content unreadable. Repointed to surface roles.
- Notification badge and broadcast recipient-remove hover: pale negative text token beneath white text/glyphs. Repointed to permanent danger fill.
- Product gallery primary badge: permanent accent fill replaces pale brand text token under white badge text.

Two final corrections were recommended to the root agent:

1. Webhook block-action hover still overrides the otherwise-correct shared action fill with `dangerColor` (pale rose in dark) while keeping white glyphs. Use the permanent danger fill for this specific filled action.
2. Material's system `primary` is the theme link color (pale teal in dark), but `on-primary` was fixed white. Add a distinct Material on-primary foreground: white in light, deep teal (`appBrand950`) in dark. Keep Tagus's explicit permanent accent fill/white foreground independent. Installed Material `checkbox/_m3-checkbox.scss` confirms the checkmark resolves `on-primary` and selected square resolves `primary`. Apply the analogous dark foreground to system `on-error` because system error becomes pale rose in dark. This fixes stock Material roles without altering intentional Tagus filled buttons.

Non-text dots, checkbox ripples, status nodes, progress bars, and thin accent rules deliberately keep their theme-adjusted bright foreground roles; replacing every color-named background indiscriminately would introduce new dark-mode defects. No runtime contrast claim is made by this source review.

## Final orchestrator resolution

All concrete findings above were addressed before the final checks. Webhook block hover now
uses `appDangerFillColor`; Material `on-primary` and `on-error` have separate light/dark
foreground tokens, with four additional contrast assertions. The detail rollout removed
whitespace-only wrappers, collapsed all existing JSON viewers, extracted eight feature summary
children and the order money child, and moved/copy-enabled the existing audit/wallet UUIDs.
The final source-preservation check passes **44/44** pages. Lint, Angular template/spec type
checking, and Sass compilation pass. The contrast gate passes **382** token pairs.

The required full Angular test command still fails before executing any tests because of
the sandbox ancestor-directory access denial. No runtime or visual success is claimed.
