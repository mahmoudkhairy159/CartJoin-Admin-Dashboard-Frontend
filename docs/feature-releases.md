# Feature Releases

Platform admins use `/feature-releases` to select a registered release and review its linked application checks, live policy, scheduled stages, and rollout history. The eligibility preview checks the saved policy or proposed stage for a selected store and shows configured and effective outcomes. Preview requires store lookup permission.

- Release managers can draft up to 20 stages, edit and submit the draft, pause and resume rollout, apply a due stage, and request completion. Stages are at least five minutes apart. Enabled policies and stages require ownership and an expiry before completion.
- Independent approvers handle broad changes and completion. An approver cannot approve their own request. Emergency permission provides an immediate stop.
- Mutations carry the current settings revision and a reason. History shows policy snapshots and allows restoring an eligible prior policy. A restore can require approval.
- Release health shows scheduler lag, expiration warnings, and available commerce signals. Administrators with communication permission can queue an English and Arabic merchant notice for explicit eligible store IDs after completion.
- The Feature Flags page shows the historical values of retired flags. Active exposure is controlled through the release policy.

## Presentation

The page uses the same Tagus card treatment as Feature Flags and Platform Settings. Both cards use `mat-card.tagus-card`. The editor reuses the shared form wrapper and the primary Save button sits in `.app-form-actions`.

Pair each external label with its field ID. Dynamic subscript sizing keeps a field’s lower edge aligned with the adjacent action button.

```html
<div class="tagus-form-group without-icon">
  <label class="app-field-label" for="release-owner">
    {{ 'featureReleases.owner' | translate }}
  </label>
  <mat-form-field appearance="fill" subscriptSizing="dynamic">
    <input matInput id="release-owner" formControlName="owner" maxlength="120" />
  </mat-form-field>
</div>
```

The summary and form columns stack as space narrows. Store names wrap within their chips, and each remove button has a 44px touch target with visible keyboard focus. The expiration field shows the browser’s native calendar control in Chromium. Disabled fields use the dashboard’s muted surface and border tokens.

## Refresh behavior

The release page refreshes every 30 seconds while visible and on browser focus when editing and writes are idle. The open history panel refreshes on revision changes. A preview has a timestamp and is cleared when a saved policy changes.

The staged rollout and notice screens require a backend that exposes their respective APIs. The simpler policy editor remains available against the preceding single-release API.
