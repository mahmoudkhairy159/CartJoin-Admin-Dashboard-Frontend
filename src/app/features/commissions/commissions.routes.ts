import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { COMMISSION_PERMISSIONS } from './commissions.permissions';

const loadLedger = () =>
  import('./pages/commission-list/commission-list.component').then(
    (module) => module.CommissionListComponent,
  );
const loadReports = () =>
  import('./pages/commission-reports/commission-reports.component').then(
    (module) => module.CommissionReportsComponent,
  );
const loadDetail = () =>
  import('./pages/commission-detail/commission-detail.component').then(
    (module) => module.CommissionDetailComponent,
  );
const loadAdjustmentLedger = () =>
  import('./pages/commission-adjustment-list/commission-adjustment-list.component').then(
    (module) => module.CommissionAdjustmentListComponent,
  );
const loadAdjustmentForm = () =>
  import('./pages/commission-adjustment-form/commission-adjustment-form.component').then(
    (module) => module.CommissionAdjustmentFormComponent,
  );

/**
 * Mounted at `/commissions`.
 *
 * `reports` is registered **before** `:id` — the backend orders its routes the
 * same way and additionally constrains the wildcard with
 * `->whereNumber('commission')`, but Angular's router has no such constraint, so
 * the ordering here is the only thing stopping `/commissions/reports` from
 * matching the detail route with `id = 'reports'`.
 *
 * There is no `:id/edit` and no `new`: `OrderItemCommission` rows are written by
 * the capture pipeline and are immutable — the API exposes no admin write for
 * commissions at all.
 */
export const commissionRoutes: Routes = [
  {
    path: '',
    loadComponent: loadLedger,
    canMatch: [permissionGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.show,
      title: 'commissions.list.title',
      breadcrumb: 'commissions.title',
    },
  },
  {
    // MUST stay above ':id'.
    path: 'reports',
    loadComponent: loadReports,
    canMatch: [permissionGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.report,
      title: 'commissions.reports.title',
      breadcrumb: 'commissions.reports.title',
    },
  },
  {
    path: ':id',
    loadComponent: loadDetail,
    canMatch: [permissionGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.show,
      title: 'commissions.detail.title',
      breadcrumb: 'commissions.detail.title',
    },
  },
];

/**
 * Mounted at `/commission-adjustments` — a **separate backend resource** that
 * happens to share `commission.show` for reading. It has no detail endpoint, so
 * there is no `:id` route; and being append-only, no `:id/edit` either.
 *
 * `new` carries `unsavedChangesGuard`: the write is not idempotent
 * (Constraint 11), so abandoning a half-typed adjustment must be deliberate.
 */
export const commissionAdjustmentRoutes: Routes = [
  {
    path: '',
    loadComponent: loadAdjustmentLedger,
    canMatch: [permissionGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.show,
      title: 'commissions.adjustments.list.title',
      breadcrumb: 'commissions.adjustments.title',
    },
  },
  {
    path: 'new',
    loadComponent: loadAdjustmentForm,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: COMMISSION_PERMISSIONS.adjust,
      title: 'commissions.adjustments.form.title',
      breadcrumb: 'commissions.adjustments.form.title',
    },
  },
];
