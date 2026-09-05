import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import {
  CMS_PAGE_PERMISSIONS,
  CONTENT_BLOCK_PERMISSIONS,
  NAVIGATION_MENU_PERMISSIONS,
} from './cms-moderation.permissions';

/**
 * **Six** routes — a list and a detail for each of the three resources — and
 * deliberately not the usual eight.
 *
 * There is no `new` route and no `:id/edit` route on any of the three, so this
 * feature departs from the standard four-route feature shape in plan §7
 * (`frontend-implementation-plan.md:657-664`). It is not an omission: the admin
 * guard has no CMS write endpoint at all
 * (`Modules/Cms/routes/admin-api.php:13-16`), and there is correspondingly no
 * `unsavedChangesGuard` anywhere in the feature because there is no form.
 *
 * Each route carries its own resource's `*.show` key rather than inheriting the
 * parent's union, so an operator granted only `content-blocks.show` reaches the
 * blocks screens and is redirected to `/forbidden` — never signed out — on the
 * other four (§7, `frontend-implementation-plan.md:667-676`).
 *
 * The moderate action is **not** a route. It is a `POST` fired from the list
 * row menu and the detail header, gated on the resource's `*.moderate` key.
 */
export const cmsModerationRoutes: Routes = [
  {
    path: 'pages',
    loadComponent: () =>
      import('./pages/cms-page-list/cms-page-list.component').then(
        (module) => module.CmsPageListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: CMS_PAGE_PERMISSIONS.show,
      title: 'cms.pages.list.title',
      breadcrumb: 'cms.pages.title',
    },
  },
  {
    path: 'pages/:id',
    loadComponent: () =>
      import('./pages/cms-page-detail/cms-page-detail.component').then(
        (module) => module.CmsPageDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: CMS_PAGE_PERMISSIONS.show,
      title: 'cms.pages.detail.title',
      breadcrumb: 'cms.pages.title',
    },
  },
  {
    path: 'navigation-menus',
    loadComponent: () =>
      import('./pages/navigation-menu-list/navigation-menu-list.component').then(
        (module) => module.NavigationMenuListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: NAVIGATION_MENU_PERMISSIONS.show,
      title: 'cms.menus.list.title',
      breadcrumb: 'cms.menus.title',
    },
  },
  {
    path: 'navigation-menus/:id',
    loadComponent: () =>
      import('./pages/navigation-menu-detail/navigation-menu-detail.component').then(
        (module) => module.NavigationMenuDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: NAVIGATION_MENU_PERMISSIONS.show,
      title: 'cms.menus.detail.title',
      breadcrumb: 'cms.menus.title',
    },
  },
  {
    path: 'content-blocks',
    loadComponent: () =>
      import('./pages/content-block-list/content-block-list.component').then(
        (module) => module.ContentBlockListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: CONTENT_BLOCK_PERMISSIONS.show,
      title: 'cms.blocks.list.title',
      breadcrumb: 'cms.blocks.title',
    },
  },
  {
    path: 'content-blocks/:id',
    loadComponent: () =>
      import('./pages/content-block-detail/content-block-detail.component').then(
        (module) => module.ContentBlockDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: CONTENT_BLOCK_PERMISSIONS.show,
      title: 'cms.blocks.detail.title',
      breadcrumb: 'cms.blocks.title',
    },
  },
];
