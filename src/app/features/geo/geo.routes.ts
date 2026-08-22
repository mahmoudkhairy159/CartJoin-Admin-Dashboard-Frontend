import { Routes } from '@angular/router';

import { PermissionKey } from '@core/authorization/permission-keys';
import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { GeoLevel } from '@domain/models/geo.model';
import { GEO_LEVEL_CONFIGS, GeoLevelConfig } from './geo-level.config';

const loadList = () =>
  import('./pages/geo-list/geo-list.component').then((module) => module.GeoListComponent);
const loadForm = () =>
  import('./pages/geo-form/geo-form.component').then((module) => module.GeoFormComponent);
const loadDetail = () =>
  import('./pages/geo-detail/geo-detail.component').then((module) => module.GeoDetailComponent);

/**
 * One level's four routes.
 *
 * Deliberately not `createCrudRoutes()`: these three trees need a `geoLevel`
 * on every route's `data`, which is how one list, one form and one detail
 * component serve all three resources. Everything else — the permission per
 * route, `unsavedChangesGuard` on both form routes, and the `title` /
 * `breadcrumb` keys — matches that helper exactly, so the shape stays
 * recognisable next to every other feature.
 */
function geoLevelRoutes(config: GeoLevelConfig): Routes {
  const data = (permission: PermissionKey, key: string) => ({
    permission,
    geoLevel: config.level,
    title: key,
    breadcrumb: key,
  });

  return [
    {
      path: config.route,
      children: [
        {
          path: '',
          loadComponent: loadList,
          canMatch: [permissionGuard],
          data: data(config.permissions.show, `${config.namespace}.list.title`),
        },
        {
          path: 'new',
          loadComponent: loadForm,
          canMatch: [permissionGuard],
          canDeactivate: [unsavedChangesGuard],
          data: data(config.permissions.create, `${config.namespace}.form.createTitle`),
        },
        {
          path: ':id',
          loadComponent: loadDetail,
          canMatch: [permissionGuard],
          data: data(config.permissions.show, `${config.namespace}.detail.title`),
        },
        {
          path: ':id/edit',
          loadComponent: loadForm,
          canMatch: [permissionGuard],
          canDeactivate: [unsavedChangesGuard],
          data: data(config.permissions.update, `${config.namespace}.form.editTitle`),
        },
      ],
      data: { breadcrumb: `${config.namespace}.title` },
    },
  ];
}

const LEVEL_ORDER: readonly GeoLevel[] = ['country', 'state', 'city'];

/**
 * `/geo/countries`, `/geo/states`, `/geo/cities`.
 *
 * There is no `/geo` landing screen: the three resources are siblings, not a
 * hierarchy with a root page, and the nav links straight to each list. A bare
 * `/geo` redirects to countries so a hand-typed URL is not a dead end.
 */
export const geoRoutes: Routes = [
  ...LEVEL_ORDER.flatMap((level) => geoLevelRoutes(GEO_LEVEL_CONFIGS[level])),
  { path: '', pathMatch: 'full', redirectTo: 'countries' },
];
