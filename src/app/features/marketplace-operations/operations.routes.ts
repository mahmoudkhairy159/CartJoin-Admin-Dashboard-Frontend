import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { OPERATIONS_PERMISSIONS } from './operations.permissions';

export const operationsRoutes: Routes = [
  {
    path: '',
    canMatch: [permissionGuard],
    loadComponent: () =>
      import('./operations.component').then((module) => module.OperationsComponent),
    data: {
      permission: OPERATIONS_PERMISSIONS.show,
      title: 'operations.title',
      breadcrumb: 'operations.title',
    },
  },
  {
    path: ':id',
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./operations-case-detail.component').then(
        (module) => module.OperationsCaseDetailComponent,
      ),
    data: {
      permission: OPERATIONS_PERMISSIONS.show,
      title: 'operations.detailTitle',
      breadcrumb: 'operations.detailTitle',
    },
  },
];
