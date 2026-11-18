# Detail presentation preservation checklist

Checks original displayed expressions, action bindings, tab IDs and page-state bindings against the page and its presentational children. Technical ID labels now live in the shared disclosure; every original record ID remains an input binding. Date replacements are checked against the explicit field-to-relative-date migration ledger, including the original empty fallback. This is a source-level loss check, not a visual or runtime proof.

| Screen                   | Original displayed expressions | Action bindings | Original tab IDs                                               | Result |
| ------------------------ | -----------------------------: | --------------: | -------------------------------------------------------------- | ------ |
| admin-detail             |                             33 |               4 | overview                                                       | PASS   |
| audit-log-detail         |                             24 |               3 | Overview added                                                 | PASS   |
| banner-detail            |                             41 |               5 | overview                                                       | PASS   |
| brand-detail             |                             30 |               5 | overview                                                       | PASS   |
| category-detail          |                             40 |               5 | overview                                                       | PASS   |
| cms-page-detail          |                             29 |               4 | overview, locale-en, locale-ar                                 | PASS   |
| content-block-detail     |                             14 |               4 | overview, locale-en, locale-ar                                 | PASS   |
| navigation-menu-detail   |                             21 |               4 | overview, locale-en, locale-ar                                 | PASS   |
| commission-detail        |                             31 |               4 | Overview added                                                 | PASS   |
| color-detail             |                              9 |               3 | overview                                                       | PASS   |
| tag-detail               |                             11 |               3 | overview                                                       | PASS   |
| coupon-detail            |                             57 |               4 | overview, products, categories                                 | PASS   |
| currency-detail          |                             22 |               4 | overview                                                       | PASS   |
| faq-category-detail      |                             23 |               4 | overview, faqs                                                 | PASS   |
| faq-detail               |                             15 |               4 | overview                                                       | PASS   |
| flash-sale-detail        |                             31 |               3 | overview, products                                             | PASS   |
| geo-detail               |                             29 |               4 | overview, states, cities, taxes, cities                        | PASS   |
| invoice-detail           |                             85 |               5 | overview, items, orders, snapshots                             | PASS   |
| notification-detail      |                             47 |               7 | overview, translations, recipients                             | PASS   |
| order-detail             |                             73 |               3 | overview, items, addresses, timeline, notes, payments          | PASS   |
| payment-detail           |                             56 |               3 | overview, settled-orders                                       | PASS   |
| price-list-detail        |                             19 |               3 | overview, items                                                | PASS   |
| product-detail           |                             40 |               3 | overview, variants                                             | PASS   |
| refund-detail            |                             40 |               3 | overview, items, timeline                                      | PASS   |
| return-detail            |                             85 |               3 | overview, items, shipments, timeline                           | PASS   |
| review-detail            |                             27 |               5 | overview, images, responses                                    | PASS   |
| role-detail              |                             17 |               4 | details, admins                                                | PASS   |
| seo-redirect-detail      |                             16 |               3 | Overview added                                                 | PASS   |
| shipment-detail          |                             68 |               3 | overview, timeline, items, labels, quotes                      | PASS   |
| shipping-provider-detail |                             51 |               3 | overview, labels, rate-quotes                                  | PASS   |
| support-ticket-detail    |                             28 |               5 | Overview added                                                 | PASS   |
| tax-detail               |                             22 |               4 | overview                                                       | PASS   |
| tenant-admin-detail      |                             49 |               6 | overview                                                       | PASS   |
| tenant-branch-detail     |                             28 |               3 | overview                                                       | PASS   |
| tenant-role-detail       |                             16 |               3 | overview                                                       | PASS   |
| tenant-vendor-detail     |                             32 |               8 | overview                                                       | PASS   |
| tenant-detail            |                             29 |               4 | overview, branches, admins, roles, taxes, tenant-vendors       | PASS   |
| user-group-detail        |                             16 |               3 | overview                                                       | PASS   |
| user-detail              |                             38 |               5 | overview                                                       | PASS   |
| vendor-admin-detail      |                             32 |               5 | overview                                                       | PASS   |
| vendor-role-detail       |                             18 |               3 | overview                                                       | PASS   |
| vendor-detail            |                             25 |               4 | overview, admins, roles, documents, payout-accounts, addresses | PASS   |
| wallet-case-detail       |                             39 |               5 | Overview added                                                 | PASS   |
| webhook-delivery-detail  |                             35 |               3 | overview, attempts, payload                                    | PASS   |
