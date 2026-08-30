import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { COLOR_PERMISSIONS, CONFIG_PERMISSIONS, TAG_PERMISSIONS } from './core.permissions';

const loadConfigs = () =>
  import('./pages/configs-page/configs-page.component').then(
    (module) => module.ConfigsPageComponent,
  );
const loadTagList = () =>
  import('./pages/tag-list/tag-list.component').then((module) => module.TagListComponent);
const loadTagForm = () =>
  import('./pages/tag-form/tag-form.component').then((module) => module.TagFormComponent);
const loadTagDetail = () =>
  import('./pages/tag-detail/tag-detail.component').then((module) => module.TagDetailComponent);
const loadColorList = () =>
  import('./pages/color-list/color-list.component').then((module) => module.ColorListComponent);
const loadColorForm = () =>
  import('./pages/color-form/color-form.component').then((module) => module.ColorFormComponent);
const loadColorDetail = () =>
  import('./pages/color-detail/color-detail.component').then(
    (module) => module.ColorDetailComponent,
  );

export const configsRoutes: Routes = [
  {
    path: '',
    loadComponent: loadConfigs,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: CONFIG_PERMISSIONS.show,
      title: 'configs.title',
      breadcrumb: 'configs.title',
    },
  },
];

export const tagsRoutes: Routes = [
  {
    path: '',
    loadComponent: loadTagList,
    canMatch: [permissionGuard],
    data: {
      permission: TAG_PERMISSIONS.show,
      title: 'tags.title',
      breadcrumb: 'tags.title',
    },
  },
  {
    path: 'new',
    loadComponent: loadTagForm,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: TAG_PERMISSIONS.create,
      title: 'tags.form.createTitle',
      breadcrumb: 'tags.form.createTitle',
    },
  },
  {
    path: ':id',
    loadComponent: loadTagDetail,
    canMatch: [permissionGuard],
    data: {
      permission: TAG_PERMISSIONS.show,
      title: 'tags.detail.title',
      breadcrumb: 'tags.detail.title',
    },
  },
  {
    path: ':id/edit',
    loadComponent: loadTagForm,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: TAG_PERMISSIONS.update,
      title: 'tags.form.editTitle',
      breadcrumb: 'tags.form.editTitle',
    },
  },
];

export const colorsRoutes: Routes = [
  {
    path: '',
    loadComponent: loadColorList,
    canMatch: [permissionGuard],
    data: {
      permission: COLOR_PERMISSIONS.show,
      title: 'colors.title',
      breadcrumb: 'colors.title',
    },
  },
  {
    path: 'new',
    loadComponent: loadColorForm,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: COLOR_PERMISSIONS.create,
      title: 'colors.form.createTitle',
      breadcrumb: 'colors.form.createTitle',
    },
  },
  {
    path: ':id',
    loadComponent: loadColorDetail,
    canMatch: [permissionGuard],
    data: {
      permission: COLOR_PERMISSIONS.show,
      title: 'colors.detail.title',
      breadcrumb: 'colors.detail.title',
    },
  },
  {
    path: ':id/edit',
    loadComponent: loadColorForm,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: COLOR_PERMISSIONS.update,
      title: 'colors.form.editTitle',
      breadcrumb: 'colors.form.editTitle',
    },
  },
];
