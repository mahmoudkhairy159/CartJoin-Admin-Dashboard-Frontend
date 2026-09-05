import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { SEARCH_QUERY_LOG_PERMISSIONS } from './search-query-log.permissions';

/**
 * **One** route, because the module exposes one endpoint. There is no detail
 * route (`GET search/query-log/{id}` does not exist), no form route and no
 * export route — a `:id` path here would resolve to a 404 by construction.
 */
export const searchQueryLogRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/search-query-log-list/search-query-log-list.component').then(
        (module) => module.SearchQueryLogListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SEARCH_QUERY_LOG_PERMISSIONS.show,
      title: 'searchQueryLog.list.title',
      breadcrumb: 'searchQueryLog.title',
    },
  },
];
