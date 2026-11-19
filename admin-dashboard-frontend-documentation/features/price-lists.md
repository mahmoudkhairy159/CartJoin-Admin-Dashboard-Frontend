# Price Lists and User Groups

Platform staff inspect store pricing across tenants. Store staff manage lists and membership from the tenant dashboard.

## Admin API

| Method | Path                                 | Permission       |
| ------ | ------------------------------------ | ---------------- |
| GET    | /api/admin/v1/price-lists            | price_lists.show |
| GET    | /api/admin/v1/price-lists/{id}       | price_lists.show |
| GET    | /api/admin/v1/price-lists/{id}/items | price_lists.show |
| GET    | /api/admin/v1/user-groups            | user_groups.show |
| GET    | /api/admin/v1/user-groups/{id}       | user_groups.show |

Price-list index filters are search, tenantId, userGroupId, currencyId, isActive, and dateRange. The enablement filter uses the stored is_active setting. The status chip displays the effective state calculated in the store timezone. Scheduled and expired prices may still be enabled.

Platform staff need both `price_lists.show` and `tenants.cross-tenant` to read price lists.

## Inspect a price list

1. Open Price lists and find the list by store, name, or customer group.
2. Open the list to see its store, group, currency, schedule, priority, and effective state. A list that requires audience review is ineligible for buyer pricing.
3. Open Items to inspect variant prices and minimum quantities. The table loads only when opened and requests one server page at a time.

The detail view requests include_items=0. The default detail response still includes the complete item relation for older clients. List and detail supply items_count and readable labels when the relations are loaded. Item pages use the standard data.data plus data.pagination envelope, ordered by item ID. The existing Items table shows fixed prices as supplied by the API and labels a `null` price “Percentage adjustment.”

The app only links to the related customer group, product, store, or currency when that destination is available to the signed-in staff member.
