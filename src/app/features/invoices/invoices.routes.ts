import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { INVOICE_PERMISSIONS } from './invoices.permissions';

/**
 * Two routes, mirroring `InvoiceController`'s two endpoints. `createCrudRoutes`
 * is deliberately **not** used: it emits `new` and `:id/edit` routes and
 * demands `create`/`update` permission keys, and the admin guard has no
 * invoice-authoring endpoint of any kind — the controller docblock states no
 * admin surface issues or cancels an invoice.
 *
 * The numbering-integrity report is **not** nested here: it is gated on a
 * different ACL key (`invoices.export`) and lives at its own backend path
 * (`/invoice-sequences/integrity`), so nesting it under `/invoices` would
 * force `invoices.show` on an admin the backend would have let through.
 * See `invoiceSequencesRoutes` below.
 */
export const invoicesRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/invoice-list/invoice-list.component').then(
        (module) => module.InvoiceListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVOICE_PERMISSIONS.show,
      title: 'invoices.list.title',
      breadcrumb: 'invoices.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/invoice-detail/invoice-detail.component').then(
        (module) => module.InvoiceDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVOICE_PERMISSIONS.show,
      title: 'invoices.detail.title',
      breadcrumb: 'invoices.detail.title',
    },
  },
];

/**
 * `GET /invoice-sequences/integrity` — a cross-tenant diagnostics report, not
 * a CRUD screen: one row per `(tenant_id, series, period)` numbering sequence,
 * returned as a bare array with no pagination. Gated on `invoices.export`,
 * which on this guard buys the report rather than a download (there is no
 * admin export route).
 */
export const invoiceSequencesRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/invoice-sequence-integrity/invoice-sequence-integrity.component').then(
        (module) => module.InvoiceSequenceIntegrityComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: INVOICE_PERMISSIONS.sequenceIntegrity,
      title: 'invoices.sequences.title',
      breadcrumb: 'invoices.sequences.title',
    },
  },
];
