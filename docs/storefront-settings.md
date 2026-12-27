# Storefront settings

Platform admins can review a store’s saved configuration at `/storefront-settings?tenant=<id>`.
The viewer resolves the store through the shared picker before requesting
`GET /api/admin/v1/storefront/settings?tenant_id=<id>`. The route requires
`storefront.settings.show`. Store operators make changes in their tenant dashboard.

Changing stores cancels the previous settings request immediately. Editing the current
store name clears both the displayed record and the store in the URL. A shared link
stays on the selection prompt until the directory confirms its store. If a store has
since been removed, the viewer shows a missing record and keeps the admin signed in.
Choose another store in the picker or change the store selected in the dashboard header.

The response omits `tenant_id`, so the viewer keeps one active request for the selected
store. The backend can create default settings on the first read of an existing store.
Missing or conflicting identifiers return 422. If the store no longer exists when
the backend tries to initialize settings, it returns 404.

## Presentation

The previous cards let browser defaults indent each value, which was especially visible in Arabic.
Missing artwork, URLs and timestamps also used the same loosely spaced label and value layout.
The viewer now uses the dashboard’s Tagus-derived detail columns, definition list, status chips,
relative date, and image preview. The shared page header supplies the page title. Hairline dividers
group each label with its value. Announcement and availability rows place the label beside the
value when the card is wide enough. On smaller
cards, they stack in reading order. Branding rows keep their image previews and show subdued text
for missing or unavailable assets. Social links use localized platform names where available and
wrap long URLs without widening their card.

Use the paired row class for simple fields inside this viewer. Keep the text direction on the
inline value so the surrounding row can follow the dashboard language.

```html
<app-definition-list class="storefront-settings__rows storefront-settings__rows--paired">
  <div class="storefront-settings__row">
    <dt>{{ 'storefrontSettings.fields.announcementBarUrl' | translate }}</dt>
    <dd><bdi dir="ltr">{{ record.announcement_bar_url }}</bdi></dd>
  </div>
</app-definition-list>
```

The layout styles are scoped to the Storefront Settings viewer. It uses the shared theme tokens for
both color modes. The Custom CSS disclosure displays the saved stylesheet as text.

## Verification

Checked the updated template and styles in a local Chromium preview with mocked settings at 390px
and 1440px in Arabic and English across light and dark themes. Checked long URL wrapping, keyboard
focus on links, the image preview and its Escape shortcut, and both missing and broken artwork.
Angular template diagnostics ran without emitting a build. The preview used local sample data.
