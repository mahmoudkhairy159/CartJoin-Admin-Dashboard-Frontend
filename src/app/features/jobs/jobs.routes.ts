import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { JOB_CENTER_PERMISSIONS } from './jobs.permissions';

/**
 * Mounted at `/jobs`. One screen; there is no detail route because a job id is
 * not addressable outside the session that created it.
 */
export const jobsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/job-center/job-center.component').then((module) => module.JobCenterComponent),
    canMatch: [permissionGuard],
    data: {
      // Any-of: whoever can queue a job may watch the queue.
      permission: JOB_CENTER_PERMISSIONS,
      title: 'jobs.title',
      breadcrumb: 'jobs.title',
    },
  },
];
