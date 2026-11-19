# Marketplace operations — platform oversight

Verified against the read-only in-repository backend checkout at `6f921cb5`.
Routes: `/marketplace-operations` and `/marketplace-operations/:id`.

## Contract and boundaries

All calls use `/api/admin/v1/marketplace-operations`, `admin-api`, and
`marketplace-operations.show`. Reviews and assignment additionally require
`marketplace-cases.review`. Permissions and seven operation enums are generated
from the in-repository checkout; no tenant header is sent.

| Method | Path                             | Purpose                                      |
| ------ | -------------------------------- | -------------------------------------------- |
| GET    | `/summary`                       | Case counts and pending order projections    |
| GET    | `/cases`                         | Searchable, paginated cases                  |
| GET    | `/queues/{key}`                  | Paginated operational evidence               |
| GET    | `/cases/{id}`                    | Case context and newest 100 immutable events |
| GET    | `/cases/{id}/events?before_id=…` | Older event cursor                           |
| GET    | `/cases/{id}/reviewers`          | Eligible active staff of the owning store    |
| POST   | `/cases/{id}/review`             | Explicit warning, resolution or dismissal    |
| PUT    | `/cases/{id}/assignment`         | Reviewer and optional deadline change        |

Only summary, case index and queue GET requests accept the header store filter
as query `tenantId`. Detail, history, roster and mutations derive ownership from
the case. The platform does not publish a store policy, accept it for a vendor,
or create a case through this surface. Wrong-store references remain server
controlled. Review never changes approval, commissions or payout instructions.

## User flow

1. Open **Marketplace → Marketplace operations**. Confirm the store filter.
2. Search/filter cases, or choose one of seven evidence queues. Empty results
   are distinct from loading and failed requests. Currency amounts remain
   decimal strings with currency codes; queues contain no bank/file secrets.
3. Open a case. Overview shows store, vendor, current owner, category and deadline.
   Read the separate lazy **Case history** tab before deciding; named actors link
   through independently guarded destinations, unresolved actors show role only.
4. Write at least ten characters and explicitly choose warning, resolution or
   dismissal. There is no default warning. Responses include the expected
   revision and a payload-specific UUID; an interrupted retry reuses its receipt.
5. Assignment is a separate recorded action. Choose an eligible store reviewer.
   An untouched deadline is omitted, retaining its seconds; enter both local date
   and time to change it, or clear both to remove it. Partial dates cannot submit.

Refresh preserves notes, outcome and changed assignment fields. Router navigation
uses the shared unsaved-changes guard; discard is explicit. Conflict feedback
invites refresh before another decision. A successful mutation clears its draft.
History merges by event ID and reopens its cursor if a new 100-event window
would otherwise leave a gap. Closed cases expose no mutation controls.

Queues: late dispatch, expiring documents, required evidence, participation,
offers under review, open returns, payout exceptions. An under-review offer is
not a rejected offer. Payout references are plain text because this dashboard
has no payout detail route. Queue evidence does not automatically create a
warning, close a case, debit money or suspend a vendor.

## Payment and refund reconciliation

The **Payment reconciliation** and **Refund reconciliation** queues require the
corresponding finance read permission in addition to Marketplace operations
access. The selected store scopes the queue. Opening a case shows the amount
and currency when available, its current state, reason and recorded history
through the owning finance module. Related invoices, orders, payments and
refunds use their own permissions.

Platform staff can refresh a case and read its history. A tenant finance
operator handles verification or replacement through the store workspace.

## Design and verification

The external `/tagus` source is absent on this machine. This feature reuses the
existing Tagus-derived SupportTicket detail and Billing/list ports: detail-page,
detail-header, detail-tabs, info-card, list controller, filter bar, data-table,
entity-card, actor/entity links, date/time fields and existing SCSS tokens.
No third-party template files are added. EN/AR catalogues include all controls.

Focused service/detail/store-switch safeguards: 13 tests pass. Catalogue and
tenant-scope regression checks: 26 pass. Navigation: 16 pass after updating its
expected Marketplace children and checking the new permission. Generated-type
drift check (145 files), scoped ESLint, production and development builds pass.
EN/AR browser checks covered reviewer assignment, preserved refresh drafts,
explicit dismissal, named immutable history, evidence queues and selected store
filter. At 390px the list uses cards; Arabic/light/dark layouts were inspected
without page overflow. No browser console errors were recorded. Screenshots use
an explicitly synthetic local policy/case and change no real order or payment.
