# Subscription and assisted activation

Implemented against the read-only in-repository backend checkout at 5562b3bc. Source contracts: Modules/Subscription routes/admin-api.php, admin controllers, Form Requests, resources and ACL keys. The source checkout was updated by Git fast-forward, never edited.

Open `/subscription-plans`, `/merchant-applications`, or `/subscription` for platform billing. Package terms are versioned and bilingual. The package editor starts in test mode and supports commercial offers. Before publication, review the exact version, billing cadence, quotas, offer type, and grant changes. Test offers are eligible for enrollment in simulation-enabled environments.

Application review shows the original requested version and the approved version. If the requested offer is unavailable, select an eligible replacement and explain the change in your review notes. For historical applications where the original selection is unrecoverable, the screen marks it unavailable. Tenant billing requires an explicit admin tenant selection. Finance actions retry paid provisioning or void unpaid invoices with a retained reason. Accepted package terms and paid evidence remain immutable.

The shared ApiClient normalizes backend paginated data to items; invoice/application lists use that normalized shape. Populated-response tests cover this boundary. Backend permissions subscriptions.show/manage and merchant-applications.show/manage gate routes, navigation and writes.

## Package feature grants

Open **Packages & versions** to see the features included in a published version, grouped by tenant, vendor and customer. **Create next version** copies that package's grants and proposes the next version number for its code. Vendor features require Marketplace. A new independent package starts with an empty selection.

Open **Subscription** and select a store to see its current package grants and effective store defaults for the three audiences. The decision includes subscription status and commerce mode. The tenant dashboard manages individual vendor and customer exceptions, which the action APIs evaluate alongside existing role permissions and business rules. Quotes list the features gained or removed by the proposed change.

Validation: eight focused API contract tests passed, targeted ESLint passed, development and production builds passed. Existing production style-budget/unused-import warnings remain unrelated. Local English/Arabic browser checks verified package listing, review rows and tenant test billing; no admin console errors. Captures use synthetic local data and no real money.
