import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { AUDIT_LOG_PERMISSIONS } from './audit-logs.permissions';

/**
 * Two routes for the two *navigable* endpoints. `createCrudRoutes` is
 * deliberately **not** used: the AuditLog module declares no write routes and
 * no FormRequests, so there is nothing for a create/edit route to point at.
 *
 * `GET /audit-logs/export` gets no route of its own — it returns JSON rather
 * than a page or a file, and is invoked from the list toolbar behind
 * `audit-logs.export`.
 */
export const auditLogsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/audit-log-list/audit-log-list.component').then(
        (module) => module.AuditLogListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: AUDIT_LOG_PERMISSIONS.show,
      title: 'auditLogs.list.title',
      breadcrumb: 'auditLogs.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/audit-log-detail/audit-log-detail.component').then(
        (module) => module.AuditLogDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: AUDIT_LOG_PERMISSIONS.show,
      title: 'auditLogs.detail.title',
      breadcrumb: 'auditLogs.detail.title',
    },
  },
];
