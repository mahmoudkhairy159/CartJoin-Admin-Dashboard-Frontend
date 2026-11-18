# Dialog redesign inventory and verification

All **14 concrete dialog components** now use `app-dialog-shell`. Existing callers, data interfaces, close result values, services and request behavior are preserved. Commission adjustment is a routed form; its confirmation inherits the shell via ConfirmDialog. Admin, role, notification, product, loyalty and profile flows likewise reuse ConfirmDialog or TypeToConfirmDialog.

## Anatomy and unattended decisions

- Reference: Tagus `ui-kit/dialog/big-form-dialog/create-user-dialog.html` and its existing application port. One header now supplies icon, h2 title, optional subtitle and a 44px close target. Projected native forms retain the submit boundary around Material content/actions; shared CSS provides a scrollable body and sticky, end-aligned footer.
- Sizes: sm (480px), md (640px), lg (960px), fullscreen-on-mobile; existing caller widths remain respected. Default/danger/warning tones use semantic tokens.
- Settlement/payout remain large dialogs rather than drawers: they are existing row-backed snapshots with close/filter results, and retaining Material semantics avoids a second interaction model. Their InfoCard composes Track C DefinitionList automatically.
- Material retains focus trapping/return. The shell focuses the first field after opening, or Cancel for danger. MatDialogTitle names the existing container; danger changes that container to alertdialog without a nested dialog. Short introductory paragraphs or subtitles supply aria-describedby.
- Dirty forms, selected files, chosen map positions and pending reorder state block backdrop dismissal. Escape explicitly follows the existing close handler when idle; busy dialogs disable exits and announce labelled progress. Material disableClose alone blocks both Escape and backdrop, hence this explicit distinction.
- Filled destructive buttons use appDangerFillColor/appOnPrimaryColor; pale dark-theme negative text is reserved for labels/tints.
- No new copy keys: all labels and loading text reuse existing bilingual keys.

## Bugs found/fixed

| ID  | Finding                                                            | Treatment                                                       |
| --- | ------------------------------------------------------------------ | --------------------------------------------------------------- |
| D1  | Duplicated headings/chrome, narrow close targets                   | Shared h2 header, token surfaces, sticky actions, 44px controls |
| D2  | Accidental backdrop dismissal loses unsaved dialog edits           | Shell dirty input protects backdrop                             |
| D3  | Cancel/X available during several in-flight mutations              | Shell busy plus disabled existing cancel controls               |
| D4  | Import file picker lacked accessible name                          | Existing translated file label; regression assertion            |
| D5  | Location search spinner lacked accessible name                     | Existing translated loading label                               |
| D6  | 280px card minimum could overflow narrow settlement/payout dialogs | Responsive minmax(min(100%, 280px), 1fr)                        |
| D7  | Settlement hash used obsolete mono token                           | appFontMono                                                     |
| D8  | Pale dark-theme danger fills produced low-contrast white text      | Dedicated solid danger-fill/on-primary tokens                   |

## Preservation matrix

Original source snapshots were compared with migrated templates: all original body display expressions, event handler expressions, form controls and test IDs remain. Title/close controls were moved to shell inputs/output. The feature classes were unchanged by the dialog migration. A concurrent payout display helper update renamed currencyName to currencyCode and adds the existing currency code beside the amount; it is preserved, not overwritten by this migration.

| Dialog                       | Body expressions | Form controls | Event bindings | Feature class                              | Original content |
| ---------------------------- | ---------------: | ------------: | -------------: | ------------------------------------------ | ---------------- |
| coupon-delete-dialog         |                4 |             0 |              2 | Unchanged                                  | All retained     |
| faq-reorder-dialog           |                5 |             0 |              6 | Unchanged                                  | All retained     |
| payout-details-dialog        |               20 |             0 |              2 | Concurrent display helper update; see note | All retained     |
| payout-hold-dialog           |               16 |             1 |              2 | Unchanged                                  | All retained     |
| settlement-details-dialog    |               19 |             0 |              1 | Concurrent display helper update; see note | All retained     |
| vendor-address-dialog        |               16 |             5 |              2 | Unchanged                                  | All retained     |
| vendor-document-dialog       |               18 |             2 |              7 | Unchanged                                  | All retained     |
| vendor-payout-account-dialog |               12 |             3 |              3 | Unchanged                                  | All retained     |
| account-freeze-dialog        |               15 |             4 |              2 | Unchanged                                  | All retained     |
| webhook-block-dialog         |                9 |             1 |              2 | Unchanged                                  | All retained     |
| confirm-dialog               |                3 |             0 |              2 | Unchanged                                  | All retained     |
| import-dialog                |               30 |             0 |             12 | Unchanged                                  | All retained     |
| location-picker-dialog       |               13 |             0 |              8 | Unchanged                                  | All retained     |
| type-to-confirm-dialog       |                5 |             0 |              3 | Unchanged                                  | All retained     |

## Verification

- Focused ESLint on all migrated dialog TS/templates and shell/spec: pass, zero diagnostics.
- `npx.cmd tsc --noEmit -p tsconfig.spec.json`: pass, exit 0.
- `npx.cmd ngc --noEmit -p tsconfig.spec.json`: pass, exit 0; Angular template type-checking completed without esbuild.
- `npx.cmd ng test --watch=false --filter '*dialog*'`: blocked during bundle compilation by sandbox `Cannot read directory ../../../../../..: Access is denied` for existing SCSS/font dependencies; **0 tests executed**.
- `cmd /c "npx ng test --watch=false --filter *dialog-shell*"`: same environment failure; **0 tests executed**.
- Six new shell tests cover form containment, dirty backdrop/Escape, busy close/announcement, first-field focus, destructive Cancel focus and close forwarding. Added import accessible-name and destructive-tone assertions to existing component suites.

## Not performed / remaining limits

No dialog is left unmigrated. Screenshots and running-app visual checks (desktop/tablet/mobile, light/dark, EN/AR, keyboard/touch, reduced motion) were skipped as directed. No dev server or build command was run. Real screen-reader/focus-trap/return checks remain unperformed; Material/CDK owns them. Static checks do not establish rendered contrast or viewport clipping. Tests could not execute because of the sandbox compilation failure above.

### coupon-delete-dialog

Source: `src/app/features/coupons/components/coupon-delete-dialog/coupon-delete-dialog.component.ts`

Original display expressions (retained):

- `'coupons.delete.prompt' | translate: { code: data.code }`
- `message`
- `'dialog.cancel' | translate`
- `(busy() ? 'coupons.delete.deleting' : 'coupons.actions.delete') | translate`

Original actions (retained):

- `cancel()`
- `confirm()`

### faq-reorder-dialog

Source: `src/app/features/faqs/components/faq-reorder-dialog/faq-reorder-dialog.component.ts`

Original display expressions (retained):

- `'faqs.reorder.description' | translate`
- `'faqs.reorder.categoryScope' | translate`
- `message | translate`
- `'actions.cancel' | translate`
- `(saving() ? 'faqs.reorder.saving' : 'faqs.reorder.save') | translate`

Original actions (retained):

- `close()`
- `load()`
- `onCategoryChange($event)`
- `onOrderChange($event)`
- `onTenantChange($event)`
- `save()`

### payout-details-dialog

Source: `src/app/features/settlements/components/payout-details-dialog/payout-details-dialog.component.ts`

Original display expressions (retained):

- `'payouts.columns.status' | translate`
- `statusText()`
- `'payouts.columns.amount' | translate`
- `payout.amount`
- `'payouts.columns.tenant' | translate`
- `'payouts.columns.vendor' | translate`
- `'payouts.columns.currency' | translate`
- `'payouts.columns.settlement' | translate`
- `empty`
- `'payouts.columns.provider' | translate`
- `payout.provider || empty`
- `'payouts.columns.transferReference' | translate`
- `payout.transfer_reference || empty`
- `'payouts.fields.proofReference' | translate`
- `payout.proof_reference || empty`
- `'payouts.fields.payoutAccount' | translate`
- `empty`
- `'payouts.details.destinationMasked' | translate`
- `'payouts.details.filterBySettlement' | translate`
- `'actions.close' | translate`

Original actions (retained):

- `close()`
- `filterBySettlement()`

### payout-hold-dialog

Source: `src/app/features/settlements/components/payout-hold-dialog/payout-hold-dialog.component.ts`

Original display expressions (retained):

- `'payouts.hold.prompt' | translate`
- `'payouts.columns.tenant' | translate`
- `tenantLabel()`
- `'payouts.columns.vendor' | translate`
- `payout.vendor_id`
- `'payouts.columns.payoutNumber' | translate`
- `payoutNumber()`
- `'payouts.columns.amount' | translate`
- `amountLabel()`
- `summary | translate`
- `'payouts.hold.reasonLabel' | translate`
- `'payouts.hold.reasonLabel' | translate`
- `error | translate`
- `'payouts.hold.reasonHint' | translate: { min: minLength, max: maxLength }`
- `'actions.cancel' | translate`
- `(busy() ? 'payouts.hold.holding' : 'payouts.actions.hold') | translate`

Original actions (retained):

- `close()`
- `submit()`

### settlement-details-dialog

Source: `src/app/features/settlements/components/settlement-details-dialog/settlement-details-dialog.component.ts`

Original display expressions (retained):

- `'settlements.columns.status' | translate`
- `statusText()`
- `'settlements.columns.tenant' | translate`
- `'settlements.columns.vendor' | translate`
- `'settlements.columns.currency' | translate`
- `'settlements.columns.period' | translate`
- `periodText()`
- `'settlements.columns.grossAmount' | translate`
- `settlement.gross_amount`
- `'settlements.columns.commissionAmount' | translate`
- `settlement.commission_amount`
- `'settlements.columns.netAmount' | translate`
- `settlement.net_amount`
- `'settlements.columns.carryForwardAmount' | translate`
- `settlement.carry_forward_amount`
- `'settlements.fields.calculationHash' | translate`
- `settlement.calculation_hash || empty`
- `'settlements.details.linesUnavailable' | translate`
- `'actions.close' | translate`

Original actions (retained):

- `close()`

### vendor-address-dialog

Source: `src/app/features/vendor-addresses/components/vendor-address-dialog/vendor-address-dialog.component.ts`

Original display expressions (retained):

- `'vendorAddresses.dialog.subtitle' | translate: { vendor: data.vendorName ?? '' }`
- `summary | translate`
- `'vendorAddresses.dialog.sections.details' | translate`
- `'vendorAddresses.fields.type' | translate`
- `option.label`
- `'vendorAddresses.fields.phone' | translate`
- `error | translate`
- `'vendorAddresses.fields.line1' | translate`
- `error | translate`
- `'vendorAddresses.fields.line2' | translate`
- `error | translate`
- `'vendorAddresses.fields.postalCode' | translate`
- `error | translate`
- `'vendorAddresses.dialog.sections.location' | translate`
- `'actions.cancel' | translate`
- `'actions.save' | translate`

Original actions (retained):

- `close()`
- `submit()`

### vendor-document-dialog

Source: `src/app/features/vendor-documents/components/vendor-document-dialog/vendor-document-dialog.component.ts`

Original display expressions (retained):

- `'vendorDocuments.dialog.subtitle' | translate: { vendor: data.vendorName ?? '' }`
- `summary | translate`
- `'vendorDocuments.fields.type' | translate`
- `option.label`
- `error | translate`
- `'vendorDocuments.fields.status' | translate`
- `option.label`
- `'vendorDocuments.fields.file' | translate`
- `'vendorDocuments.dialog.fileOptionalOnEdit' | translate`
- `'vendorDocuments.file.prompt' | translate`
- `'vendorDocuments.file.hint' | translate`
- `chosen.name`
- `readableSize(chosen.size)`
- `'vendorDocuments.file.remove' | translate`
- `'vendorDocuments.dialog.currentFile' | translate`
- `error | translate`
- `'actions.cancel' | translate`
- `'actions.save' | translate`

Original actions (retained):

- `clearFile()`
- `close()`
- `onDragLeave($event)`
- `onDragOver($event)`
- `onDrop($event)`
- `onFileSelected($event)`
- `submit()`

### vendor-payout-account-dialog

Source: `src/app/features/vendor-payout-accounts/components/vendor-payout-account-dialog/vendor-payout-account-dialog.component.ts`

Original display expressions (retained):

- `'vendorPayoutAccounts.dialog.subtitle' | translate: { vendor: data.vendorName ?? '' }`
- `summary | translate`
- `'vendorPayoutAccounts.fields.tenant' | translate`
- `error | translate`
- `'vendorPayoutAccounts.fields.provider' | translate`
- `error | translate`
- `'vendorPayoutAccounts.fields.reference' | translate`
- `error | translate`
- `'vendorPayoutAccounts.dialog.referenceHint' | translate`
- `'vendorPayoutAccounts.fields.verified' | translate`
- `'actions.cancel' | translate`
- `'actions.save' | translate`

Original actions (retained):

- `close()`
- `form.controls.is_verified.setValue($event.checked ? 1 : 0)`
- `submit()`

### account-freeze-dialog

Source: `src/app/features/wallet/components/account-freeze-dialog/account-freeze-dialog.component.ts`

Original display expressions (retained):

- `descriptionKey() | translate`
- `summary | translate`
- `conflictHint() | translate`
- `'wallet.lifecycle.fields.account' | translate`
- `error | translate`
- `'wallet.lifecycle.fields.accountHelp' | translate`
- `error | translate`
- `'wallet.lifecycle.fields.tenantHelp' | translate`
- `'wallet.lifecycle.fields.reasonCode' | translate`
- `error | translate`
- `'wallet.lifecycle.fields.reasonCodeHelp' | translate`
- `'wallet.lifecycle.fields.note' | translate`
- `error | translate`
- `'actions.cancel' | translate`
- `submitKey() | translate`

Original actions (retained):

- `close()`
- `submit()`

### webhook-block-dialog

Source: `src/app/features/webhooks/components/webhook-block-dialog/webhook-block-dialog.component.ts`

Original display expressions (retained):

- `'webhooks.block.description' | translate: { tenant: data.tenantName }`
- `data.url`
- `summary | translate`
- `'webhooks.block.hint' | translate`
- `'webhooks.block.fields.reason' | translate`
- `error | translate`
- `'webhooks.block.fields.reasonHelp' | translate`
- `'actions.cancel' | translate`
- `'webhooks.block.submit' | translate`

Original actions (retained):

- `close()`
- `submit()`

### confirm-dialog

Source: `src/app/shared/components/confirm-dialog/confirm-dialog.component.ts`

Original display expressions (retained):

- `data.body | translate: data.bodyParams`
- `data.cancelLabel ?? 'dialog.cancel' | translate`
- `data.confirmLabel ?? 'dialog.confirm' | translate`

Original actions (retained):

- `close(false)`
- `close(true)`

### import-dialog

Source: `src/app/shared/components/import-dialog/import-dialog.component.ts`

Original display expressions (retained):

- `'export.import.template.hint' | translate`
- `(templateDownloading() ? 'export.import.template.downloading' : 'export.import.template.action' ) | translate`
- `failure | translate`
- `'export.import.file.label' | translate`
- `'export.import.file.prompt' | translate`
- `'export.import.file.hint' | translate`
- `chosen.name`
- `readableSize(chosen.size)`
- `'export.import.file.remove' | translate`
- `failure | translate`
- `'export.import.fields.chunkSize' | translate`
- `data.overrideLabelKey ?? 'export.import.fields.override' | translate`
- `failure | translate`
- `'export.import.phase.starting' | translate`
- `'export.import.phase.polling' | translate`
- `statusLabel(state) | translate`
- `'export.import.phase.ready' | translate`
- `failureMessage(state) | translate`
- `failureMessage(state) | translate`
- `'export.import.phase.timeout' | translate`
- `'export.actions.recheck' | translate`
- `'export.import.preview.title' | translate`
- `row.label`
- `row.value`
- `'export.import.preview.empty' | translate`
- `'export.import.dispatched.message' | translate`
- `failure | translate`
- `'export.import.actions.close' | translate`
- `'export.import.actions.validate' | translate`
- `'export.import.actions.import' | translate`

Original actions (retained):

- `close()`
- `downloadTemplate()`
- `importFile()`
- `onChunkSizeInput($event)`
- `onDragLeave($event)`
- `onDragOver($event)`
- `onDrop($event)`
- `onFileChange($event)`
- `onOverrideChange($event)`
- `recheckValidation()`
- `removeFile()`
- `validateFile()`

### location-picker-dialog

Source: `src/app/shared/components/location-picker/location-picker-dialog.component.ts`

Original display expressions (retained):

- `'locationPicker.noMatches' | translate`
- `suggestion.description`
- `preview`
- `'locationPicker.resolving' | translate`
- `position.lat | number: '1.0-7'`
- `position.lng | number: '1.0-7'`
- `'locationPicker.clickToSelect' | translate`
- `'locationPicker.loading' | translate`
- `(status() === 'unconfigured' ? 'locationPicker.keyMissingLong' : 'locationPicker.unavailable' ) | translate`
- `'locationPicker.latitude' | translate`
- `'locationPicker.longitude' | translate`
- `'actions.cancel' | translate`
- `'locationPicker.confirm' | translate`

Original actions (retained):

- `cancel()`
- `confirm()`
- `onSearchInput($event)`
- `pick($event)`
- `selectSuggestion($event.option.value)`
- `setManual('lat', $event)`
- `setManual('lng', $event)`

### type-to-confirm-dialog

Source: `src/app/shared/components/type-to-confirm-dialog/type-to-confirm-dialog.component.ts`

Original display expressions (retained):

- `data.prompt | translate`
- `data.expectedValue`
- `data.expectedValue`
- `data.cancelLabel ?? 'dialog.cancel' | translate`
- `data.confirmLabel ?? 'profile.actions.closeAccount' | translate`

Original actions (retained):

- `close(false)`
- `close(true)`
- `typed.set($event)`

## Shared presentation follow-up: relative dates and header actions

- Added `shared/components/relative-date` with seven regression cases. Inputs: `value`, optional `empty`, optional `referenceTime`. It normalizes offset-free backend timestamps using the established UTC utility and uses the current I18n language with Intl.RelativeTimeFormat. The full absolute instant remains in a Material tooltip and accessible label; time elements provide machine-readable datetime and keyboard access. Calendar-only dates remain absolute; null, empty and invalid values retain the supplied placeholder. Relative text is a snapshot at component creation/referenceTime; it recomputes when its value, locale or referenceTime changes, with no per-row perpetual timers.
- Details agent integrated the primitive into 187 displays. Explicit special-format date/time displays stay unchanged.
- All 32 multi-action detail headers now separate their meaningful primary action (Edit, Print, Record adjustment) from secondary controls. The 12 headers whose only action is Back remain simple. All original action components, router links, permission checks, callbacks, test IDs and disabled bindings remain; notification Edit explicitly retains its enclosing update permission after extraction. Role header scopes are split per projection slot to avoid Angular NG8011 dropping projected actions.
- Unattended decision: secondary actions use an accessible native details/summary disclosure with a labelled group, ordinary Tab navigation, Escape close/trigger focus restoration and outside-click dismissal. We deliberately retain native button semantics rather than mislabelling nested `app-action-button` controls as ARIA menuitems. This is an overflow action disclosure, not a desktop menu with arrow-key navigation. No existing Material menus were replaced. The existing bilingual `table.columns.actions` key names the trigger/group.
- Disclosure styles reuse Tagus token surfaces, borders, radii and overlay shadow, with logical positioning, 44px trigger, visible focus and a static stacked panel below 768px. Permission-empty disclosures are hidden. No decorative motion was added.
- Added three header tests for primary/secondary containment and disabled state, Escape focus return, and permission-removed projected content. Focused ESLint and `npx.cmd ngc --noEmit -p tsconfig.spec.json` pass with no diagnostics after resolving the projection warning. Running-app visual/focus checks remain unperformed.
