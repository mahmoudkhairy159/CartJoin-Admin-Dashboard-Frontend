import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { CURRENCY_PERMISSIONS } from './currencies.permissions';

const loadList = () =>
  import('./pages/currency-list/currency-list.component').then(
    (module) => module.CurrencyListComponent,
  );
const loadForm = () =>
  import('./pages/currency-form/currency-form.component').then(
    (module) => module.CurrencyFormComponent,
  );
const loadDetail = () =>
  import('./pages/currency-detail/currency-detail.component').then(
    (module) => module.CurrencyDetailComponent,
  );

export const currencyRoutes: Routes = [
  {
    path: '',
    loadComponent: loadList,
    canMatch: [permissionGuard],
    data: {
      permission: CURRENCY_PERMISSIONS.show,
      title: 'currencies.list.title',
      breadcrumb: 'currencies.title',
    },
  },
  {
    path: 'new',
    loadComponent: loadForm,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: CURRENCY_PERMISSIONS.create,
      title: 'currencies.form.createTitle',
      breadcrumb: 'currencies.form.createTitle',
    },
  },
  {
    path: ':id',
    loadComponent: loadDetail,
    canMatch: [permissionGuard],
    data: {
      permission: CURRENCY_PERMISSIONS.show,
      title: 'currencies.detail.title',
      breadcrumb: 'currencies.detail.title',
    },
  },
  {
    path: ':id/edit',
    loadComponent: loadForm,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: CURRENCY_PERMISSIONS.update,
      title: 'currencies.form.editTitle',
      breadcrumb: 'currencies.form.editTitle',
    },
  },
];

