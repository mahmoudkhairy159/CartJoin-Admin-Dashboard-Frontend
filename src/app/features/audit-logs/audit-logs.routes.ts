import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { AUDIT_LOG_PERMISSIONS } from './audit-logs.permissions';

/** The list toolbar handles both exports. Only the list and detail need routes. */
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
