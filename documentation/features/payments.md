# Payments (platform-admin oversight)

Read-only, cross-tenant view of payment transactions — the second Commerce
oversight feature after Orders.

## Backend contract (verified against source, not docs)

`Modules/Payment/routes/admin-api.php` — exactly two routes, both GET, behind
`auth:admin-api` + `permission:payments.transactions.show`:

| Verb | Path | Controller method |
|---|---|---|
| GET | `/api/admin/v1/payments` | `Admin\PaymentController::index` |
| GET | `/api/admin/v1/payments/{payment}` | `Admin\PaymentController::show` |

There is **no** admin create/update/destroy/approve/reject/proof/export route.
Approve/reject/proof live on the **tenant** guard (`payments.gateways.manage`),
the webhook endpoint is unguarded provider-side, and `payments.export` exists
as an ACL key with **no route** — none of it belongs to this dashboard.

### Index behaviour

- Cross-tenant by design; narrowing is the `tenantId` **query filter**, never
  `X-Tenant-ID` (which is not sent anywhere in this app).
- Reads `per_page` explicitly (`(int) $request->get('per_page', 15)`), so the
  page-size selector (15/25/50) is honest — unlike Orders.
- Forwards `$request->query()` wholesale to `PaymentFilter` (eloquentfilter);
  keys are: `search` (provider + provider_transaction_id), `status`,
  `tenantId`, `orderId`, `paymentIntentId`, `userId`, `provider`, `currencyId`,
  `amountRange[0..1]`, `dateRange[0..1]`.
- **Nothing is sortable**: the repository path applies `filter()` + `latest()`
  and never reads `sortBy`/`sortDirection`.
- Eager-loads `order:id,order_number,user_id` and `currency:id,code,symbol`;
  `PaymentResource` embeds both conditionally (`whenLoaded`).

### Show behaviour

- `findOrFail` → an unknown id surfaces as **404 or 500** (the
  `ModelNotFoundException` has no renderer for this guard today). Both mean
  "no such payment" and render the not-found state.

### Resource notes

- Money (`amount`, `refunded_amount`) is `DECIMAL` → **string**, rendered
  verbatim, never parsed.
- `proof_path` is hidden on the model; only `has_proof: bool` crosses the wire.
- `metadata` is a free-form JSON blob — not interpreted by the UI.
- Enums arrive as raw string values (`PaymentStatus`, `PaymentGatewayProvider`
  generated maps own the labels; the backend `label()` returns translation
  *keys* and is never rendered).

## Feature shape

```
src/app/features/payments/
  payments.permissions.ts        # payments.transactions.show only
  payments.routes.ts (+spec)     # '' and ':id' — no create/edit routes
  models/payment-filters.model.ts
  services/payments-api.service.ts (+spec)   # CrudApiService<Payment>
  services/payment-query.util.ts             # paymentListParams()
  pages/payment-list-view.ts                 # columns, filters, chip maps
  pages/payment-list/…                       # doubles as RELATED_LIST embed
  pages/payment-detail/…
```

- List doubles as the embedded related-list: tenant detail → `tenantId`,
  currency detail → `currencyId`. `orderId` is a scope-only key (no picker).
- Order detail embeds the order's payments as a **tab** rendered from the
  show response's `payments` collection (`OrderController::show` eager-loads
  `payments`; `OrderResource` embeds via `PaymentResource`) — not a second
  API call.
- Payment detail links out via `relatedDetailTabs('order', order_id)`.

## Constraints

1. Read-only: no mutation UI anywhere; header carries navigation only.
2. Fixed sort (latest first): no sort controls.
3. Page size is a real server parameter (unlike Orders).
4. No `X-Tenant-ID` anywhere (tested).
5. Not-found covers 404 **and** 500 on show.
