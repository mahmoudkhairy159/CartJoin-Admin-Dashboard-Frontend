import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { SEO_PERMISSIONS } from './seo.permissions';

/**
 * Three routes for three endpoints (`Modules/Seo/routes/admin-api.php:17-21`),
 * deviating from the standard four-route CRUD shape because this guard has no
 * write path at all.
 *
 * Deliberately absent:
 *
 * - **`create` and `:id/edit`** — no `POST`/`PUT`/`PATCH`/`DELETE` exists here,
 *   so there is nothing to submit and no `unsavedChangesGuard` to attach.
 * - **`meta/:id`** — `GET /seo/meta/{id}` does not exist. The meta screen is a
 *   list only; a detail route would 404 by construction. The list resource
 *   already carries every field the API exposes.
 *
 * The two permissions are separate keys, so each route carries its own rather
 * than inheriting a feature-wide one from the parent registration.
 */
export const seoRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'redirects',
  },
  {
    path: 'redirects',
    loadComponent: () =>
      import('./pages/seo-redirect-list/seo-redirect-list.component').then(
        (module) => module.SeoRedirectListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SEO_PERMISSIONS.redirectsShow,
      title: 'seo.redirects.list.title',
      breadcrumb: 'seo.redirects.title',
    },
  },
  {
    path: 'redirects/:id',
    loadComponent: () =>
      import('./pages/seo-redirect-detail/seo-redirect-detail.component').then(
        (module) => module.SeoRedirectDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SEO_PERMISSIONS.redirectsShow,
      title: 'seo.redirects.detail.title',
      breadcrumb: 'seo.redirects.detail.title',
    },
  },
  {
    path: 'meta',
    loadComponent: () =>
      import('./pages/seo-meta-list/seo-meta-list.component').then(
        (module) => module.SeoMetaListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SEO_PERMISSIONS.metaShow,
      title: 'seo.meta.list.title',
      breadcrumb: 'seo.meta.title',
    },
  },
];
