# CartJoin dashboard core

The Admin repository owns the Angular 22 source for all three dashboard applications. Entry points cover URL query parsing and language changes, list requests, route focus and saved views. Tenant header scoping is an Admin adapter.

For a release, increment the package version and run `npm pack --pack-destination ../../vendor` from this directory after installing the Admin workspace dependencies. Copy the same tarball to the Tenant and Vendor `vendor/` directories, update each application's file dependency and refresh its tracked lockfiles. Each dashboard can then be built independently.

## Saved views

Pass the current list filters and sort to `SavedViewsComponent`. Lists with debounced search also pass `captureFilters` to include the text visible when the user saves. When restoring a view, cancel any queued search before applying its filters.

Views from earlier releases remain available. Open tabs in the same browser profile and account/store scope update their menus when a view is saved or deleted. Each named view is written independently, so saving a different name in another tab preserves both views.

### Entity filter labels

In the filter bar, call `createEntityFilterLabels(this.visibleFilters, this.query)` from `@cartjoin/dashboard-core/entity-filter-labels`. Read the returned `names()` by field key, use `#ID` for unresolved values and pass the picker's selected option to `select(key, option)`. The helper keeps the ID in the query. It uses the picker's `resolve(id)` when available and otherwise searches the first dropdown page. It cancels superseded requests independently, refreshes localized labels on a language change and keeps each lookup scoped to one filter bar. The filter menu loads its controls on open.

The popover uses the dashboard controls and overlay tokens in light and dark mode. Long lists scroll within the panel. Enter submits the name field, and Escape closes the panel and returns focus to the trigger.

## JSON-backed forms

Use JsonValueEditorComponent from @cartjoin/dashboard-core/json-value-editor with a reactive form control for JSON object fields. It supports typed values, nested lists and objects, row validation, and English and Arabic labels. Bind allowArray when the API permits a list at the root. Use the feature's existing submit action and display server field errors alongside the editor.
