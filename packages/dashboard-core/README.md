# CartJoin dashboard core

The Admin repository owns the Angular 22 source for all three dashboard applications. Entry points cover URL query parsing and language changes, list requests, route focus and saved views. Tenant header scoping is an Admin adapter.

For a release, increment the package version and run `npm pack --pack-destination ../../vendor` from this directory after installing the Admin workspace dependencies. Copy the same tarball to the Tenant and Vendor `vendor/` directories, update each application's file dependency and refresh its tracked lockfiles. Each dashboard can then be built independently.

## Saved views

Pass the current list filters and sort to `SavedViewsComponent`. Lists with debounced search also pass `captureFilters` to include the text visible when the user saves. When restoring a view, cancel any queued search before applying its filters.

Views from earlier releases remain available. Open tabs in the same browser profile and account/store scope update their menus when a view is saved or deleted. Each named view is written independently, so saving a different name in another tab preserves both views.

The popover uses the dashboard controls and overlay tokens in light and dark mode. Long lists scroll within the panel. Enter submits the name field, and Escape closes the panel and returns focus to the trigger.

## JSON-backed forms

Use JsonValueEditorComponent from @cartjoin/dashboard-core/json-value-editor with a reactive form control for JSON object fields. It supports typed values, nested lists and objects, row validation, and English and Arabic labels. Bind allowArray when the API permits a list at the root. Use the feature's existing submit action and display server field errors alongside the editor.
