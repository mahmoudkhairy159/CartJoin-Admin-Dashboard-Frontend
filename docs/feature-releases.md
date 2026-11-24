# Feature Releases

Platform admins use `/feature-releases` to review the shopper flash sales rollout policy. Admins with write access can edit the percentage, owner, expiration, and included stores. The eligibility preview accepts a store from the shared picker or a store ID, depending on the admin’s permissions. Change history is available below the preview.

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

## Verification

Checked Chromium at widths from 320px to 1440px with mocked release and store data. The preview covered light and dark themes, English and Arabic layouts, long store names, keyboard focus, read-only access, both store selectors, and change history. The loading state, failed request, retry, and deployment override were also verified. The Angular no-emit template check and focused ESLint and Prettier checks passed. The hosted route requires an admin sign-in.
