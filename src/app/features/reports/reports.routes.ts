import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { REPORT_PERMISSIONS } from './reports.permissions';

/**
 * Mounted at `/reports`.
 *
 * Both screens are gated on `reports.show` — the single key
 * `Admin/ReportController::__construct` binds to `show`. `reports.export` is
 * *not* a route guard: it gates the export button inside the report view, so an
 * admin who may read but not export still gets the screen.
 *
 * `:type` is validated inside the component against the ten-type union rather
 * than by a matcher, because the invalid case has to render a not-found *state*
 * inside the report shell (with the period controls still visible), not a
 * top-level 404 page.
 */
export const reportsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/report-index/report-index.component').then(
        (module) => module.ReportIndexComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REPORT_PERMISSIONS.show,
      title: 'reports.index.title',
      breadcrumb: 'reports.title',
    },
  },
  {
    path: 'customer-cohorts',
    loadComponent: () =>
      import('./cohorts/cohort-report.component').then((module) => module.CohortReportComponent),
    canMatch: [permissionGuard],
    data: {
      permission: REPORT_PERMISSIONS.show,
      title: 'cohortReports.title',
      breadcrumb: 'cohortReports.title',
    },
  },
  {
    path: 'shopping-funnel',
    loadComponent: () =>
      import('./shopping-funnel/funnel-report.component').then((m) => m.FunnelReportComponent),
    canMatch: [permissionGuard],
    data: {
      permission: REPORT_PERMISSIONS.show,
      title: 'shoppingFunnel.title',
      breadcrumb: 'shoppingFunnel.title',
    },
  },
  {
    path: 'order-operations',
    loadComponent: () =>
      import('./order-operations/operations-report.component').then(
        (module) => module.OperationsReportComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REPORT_PERMISSIONS.show,
      title: 'orderOperations.title',
      breadcrumb: 'orderOperations.title',
    },
  },
  {
    path: 'merchant-lifecycle',
    loadComponent: () =>
      import('./merchant-lifecycle/lifecycle-report.component').then(
        (m) => m.LifecycleReportComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REPORT_PERMISSIONS.show,
      title: 'merchantLifecycle.title',
      breadcrumb: 'merchantLifecycle.title',
    },
  },
  {
    path: 'export-history',
    loadComponent: () =>
      import('./pages/report-export-operations.component').then(
        (module) => module.ReportExportOperationsComponent,
      ),
    canMatch: [permissionGuard],
    data: { permission: REPORT_PERMISSIONS.export, title: 'reportExportOperations.title' },
  },
  {
    path: ':type',
    loadComponent: () =>
      import('./pages/report-view/report-view.component').then(
        (module) => module.ReportViewComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: REPORT_PERMISSIONS.show,
      title: 'reports.title',
      breadcrumb: 'reports.title',
    },
  },
];
