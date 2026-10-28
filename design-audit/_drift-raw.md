## Route inventory (from 54 lazy feature route files)

Total component routes: 104 — 38 lists, 7 create forms, 7 edit forms, 24 detail pages, 28 nested/sub views.

| Feature             | Path                               | Type                                     | Permission constant |
| ------------------- | ---------------------------------- | ---------------------------------------- | ------------------- |
| audit-logs          | / (list)                           | list                                     | —                   |
| audit-logs          | /:id                               | detail                                   | —                   |
| auth                | / (list)                           | list                                     | —                   |
| auth                | /forgot-password                   | child: forgot-password                   | —                   |
| auth                | /verify-code                       | child: verify-code                       | —                   |
| auth                | /reset-password                    | child: reset-password                    | —                   |
| auth                | /logout                            | child: logout                            | —                   |
| categories          | /tree                              | child: tree                              | —                   |
| cms-moderation      | /pages                             | child: pages                             | —                   |
| cms-moderation      | /pages/:id                         | child: pages/:id                         | —                   |
| cms-moderation      | /navigation-menus                  | child: navigation-menus                  | —                   |
| cms-moderation      | /navigation-menus/:id              | child: navigation-menus/:id              | —                   |
| cms-moderation      | /content-blocks                    | child: content-blocks                    | —                   |
| cms-moderation      | /content-blocks/:id                | child: content-blocks/:id                | —                   |
| commissions         | / (list)                           | list                                     | —                   |
| commissions         | /reports                           | child: reports                           | —                   |
| commissions         | /:id                               | detail                                   | —                   |
| commissions         | / (list)                           | list                                     | —                   |
| commissions         | /new                               | create                                   | —                   |
| core                | / (list)                           | list                                     | —                   |
| core                | / (list)                           | list                                     | —                   |
| core                | /new                               | create                                   | —                   |
| core                | /:id                               | detail                                   | —                   |
| core                | /:id/edit                          | edit                                     | —                   |
| core                | / (list)                           | list                                     | —                   |
| core                | /new                               | create                                   | —                   |
| core                | /:id                               | detail                                   | —                   |
| core                | /:id/edit                          | edit                                     | —                   |
| coupons             | /:id/redemptions                   | detail                                   | —                   |
| currencies          | / (list)                           | list                                     | —                   |
| currencies          | /new                               | create                                   | —                   |
| currencies          | /:id                               | detail                                   | —                   |
| currencies          | /:id/edit                          | edit                                     | —                   |
| feature-flags       | / (list)                           | list                                     | —                   |
| flash-sales         | / (list)                           | list                                     | —                   |
| flash-sales         | /:id                               | detail                                   | —                   |
| flash-sales         | /:id/edit                          | edit                                     | —                   |
| geo                 | / (list)                           | list                                     | —                   |
| geo                 | /new                               | create                                   | —                   |
| geo                 | /:id                               | detail                                   | —                   |
| geo                 | /:id/edit                          | edit                                     | —                   |
| gift-cards          | / (list)                           | list                                     | —                   |
| gift-cards          | /reconciliation                    | child: reconciliation                    | —                   |
| gift-cards          | /security-alerts                   | child: security-alerts                   | —                   |
| inventory           | / (list)                           | list                                     | —                   |
| invoices            | / (list)                           | list                                     | —                   |
| invoices            | /:id                               | detail                                   | —                   |
| invoices            | / (list)                           | list                                     | —                   |
| jobs                | / (list)                           | list                                     | —                   |
| loyalty             | /overview                          | child: overview                          | —                   |
| loyalty             | /reconciliation                    | child: reconciliation                    | —                   |
| loyalty             | /risk-alerts                       | child: risk-alerts                       | —                   |
| notifications       | / (list)                           | list                                     | —                   |
| notifications       | /broadcast                         | child: broadcast                         | —                   |
| notifications       | /inbox                             | child: inbox                             | —                   |
| notifications       | /:id                               | detail                                   | —                   |
| notifications       | /:id/edit                          | edit                                     | —                   |
| orders              | / (list)                           | list                                     | —                   |
| orders              | /:id                               | detail                                   | —                   |
| payments            | / (list)                           | list                                     | —                   |
| payments            | /:id                               | detail                                   | —                   |
| platform-settings   | / (list)                           | list                                     | —                   |
| price-lists         | / (list)                           | list                                     | —                   |
| price-lists         | /:id                               | detail                                   | —                   |
| profile             | / (list)                           | list                                     | —                   |
| profile             | /change-password                   | child: change-password                   | —                   |
| profile             | /devices                           | child: devices                           | —                   |
| refunds             | / (list)                           | list                                     | —                   |
| refunds             | /:id                               | detail                                   | —                   |
| reports             | / (list)                           | list                                     | —                   |
| reports             | /:type                             | child: :type                             | —                   |
| returns             | / (list)                           | list                                     | —                   |
| returns             | /:id                               | detail                                   | —                   |
| reviews             | / (list)                           | list                                     | —                   |
| reviews             | /:id                               | detail                                   | —                   |
| search-query-log    | / (list)                           | list                                     | —                   |
| seo                 | / (list)                           | list                                     | —                   |
| seo                 | /redirects/:id                     | child: redirects/:id                     | —                   |
| seo                 | /meta                              | child: meta                              | —                   |
| settlements         | / (list)                           | list                                     | —                   |
| settlements         | / (list)                           | list                                     | —                   |
| shipments           | / (list)                           | list                                     | —                   |
| shipments           | /:id                               | detail                                   | —                   |
| storefront-settings | / (list)                           | list                                     | —                   |
| support-tickets     | / (list)                           | list                                     | —                   |
| support-tickets     | /:id                               | detail                                   | —                   |
| taxes               | / (list)                           | list                                     | —                   |
| taxes               | /new                               | create                                   | —                   |
| taxes               | /:id                               | detail                                   | —                   |
| taxes               | /:id/edit                          | edit                                     | —                   |
| tenant-vendors      | / (list)                           | list                                     | —                   |
| tenant-vendors      | /new                               | create                                   | —                   |
| tenant-vendors      | /:id                               | detail                                   | —                   |
| tenants             | /:id/working-hours                 | detail                                   | —                   |
| tenants             | /:id/owners                        | detail                                   | —                   |
| tenants             | /:id/settings                      | detail                                   | —                   |
| user-groups         | / (list)                           | list                                     | —                   |
| user-groups         | /:id                               | detail                                   | —                   |
| wallet              | / (list)                           | list                                     | —                   |
| wallet              | /reconciliation-cases              | child: reconciliation-cases              | —                   |
| wallet              | /reconciliation-cases/:caseId      | child: reconciliation-cases/:caseId      | —                   |
| webhooks            | / (list)                           | list                                     | —                   |
| webhooks            | /deliveries                        | child: deliveries                        | —                   |
| webhooks            | /:webhookId/deliveries/:deliveryId | child: :webhookId/deliveries/:deliveryId | —                   |

## Drift inventory

- Hardcoded hex in **component SCSS**: 334 across 12 files
  - src/styles/_ui-kit.scss: 230
  - src/styles/_form.scss: 26
  - src/styles/_sidebar.scss: 24
  - src/styles/_header.scss: 23
  - src/styles/_overlays.scss: 17
  - src/styles/_utilities.scss: 7
  - src/app/features/products/pages/product-detail/product-detail.component.scss: 2
  - src/app/features/products/pages/product-form/product-form.component.scss: 1
- Hardcoded hex in **global partials** (excl. _tokens.scss definitions): 0
- rgb()/rgba()/hsl() literals outside tokens: 203 (top: src/styles/_ui-kit.scss=118, src/styles.scss=45, src/styles/_overlays.scss=11, src/styles/_sidebar.scss=7, src/app/features/core/pages/color-list/color-list.component.scss=2)
- Inline styles in templates: 4
  - src/app/features/dashboard/dashboard.component.html: 1
  - src/app/features/reports/pages/report-index/report-index.component.html: 1
  - src/app/features/storefront-settings/pages/storefront-settings-viewer/storefront-settings-viewer.component.html: 1
  - src/app/features/wallet/pages/wallet-overview/wallet-overview.component.html: 1
- Raw <input>/<select>/<textarea> (non-matInput) in feature templates: 3
  - src/app/features/products/pages/product-form/product-form.component.html: 2
  - src/app/features/vendor-documents/components/vendor-document-dialog/vendor-document-dialog.component.html: 1
- !important in component SCSS: 433 across 26 files
  - src/styles.scss: 197
  - src/styles/_utilities.scss: 72
  - src/styles/_ui-kit.scss: 44
  - src/styles/_tables.scss: 29
  - src/styles/_form.scss: 22
  - src/styles/_header.scss: 19
  - src/styles/_sidebar.scss: 18
  - src/styles/_motion.scss: 8
  - src/app/features/auth/components/auth-submit-button/auth-submit-button.component.scss: 3
  - src/styles/_list-toolbar.scss: 3
- Distinct border-radius values: 39
  - 8px: 66×
  - 10px: 51×
  - 50%: 30×
  - 6px: 17×
  - 30px: 16×
  - 20px: 12×
  - 4px: 10×
  - 5px: 10×
  - var(--appRadiusCard): 8×
  - 0: 7×
  - 0 !important: 7×
  - 999px: 6×
- Distinct font-size values: 36
  - 13px: 113×
  - 14px: 93×
  - 12px: 60×
  - 16px: 37×
  - 15px: 36×
  - 18px: 31×
  - 12.5px: 27×
  - 13.5px: 24×
  - 11px: 14×
  - 0.8125rem: 13×
  - 20px: 11×
  - 22px: 9×
  - 17px: 8×
  - 0.75rem: 8×
- Caption+mat-form-field adjacent pairs (label anatomy stragglers): 17
  - src/app/features/auth/pages/forgot-password/forgot-password.component.html
  - src/app/features/auth/pages/login/login.component.html
  - src/app/features/auth/pages/verify-code/verify-code.component.html
  - src/app/features/tenant-admins/pages/tenant-admin-form/tenant-admin-form.component.html
  - src/app/features/tenant-admins/pages/tenant-admin-form/tenant-admin-form.component.html
  - src/app/features/tenant-branches/pages/tenant-branch-form/tenant-branch-form.component.html
  - src/app/features/tenant-branches/pages/tenant-branch-form/tenant-branch-form.component.html
  - src/app/features/tenant-settings/pages/tenant-settings-editor/tenant-settings-editor.component.html
  - src/app/features/tenant-settings/pages/tenant-settings-editor/tenant-settings-editor.component.html
  - src/app/features/tenant-vendors/pages/tenant-vendor-detail/tenant-vendor-detail.component.html
- Legacy gray caption spans (potential double labels): 28
  - src/app/features/brands/pages/brand-form/brand-form.component.html: 3
  - src/app/features/shipping-providers/pages/shipping-provider-form/shipping-provider-form.component.html: 3
  - src/app/features/tenant-admins/pages/tenant-admin-form/tenant-admin-form.component.html: 3
  - src/app/features/vendor-admins/pages/vendor-admin-form/vendor-admin-form.component.html: 3
  - src/app/features/faqs/pages/faq-category-form/faq-category-form.component.html: 2
  - src/app/features/faqs/pages/faq-form/faq-form.component.html: 2
  - src/app/features/tenant-branches/pages/tenant-branch-form/tenant-branch-form.component.html: 2
  - src/app/features/users/pages/user-form/user-form.component.html: 2
