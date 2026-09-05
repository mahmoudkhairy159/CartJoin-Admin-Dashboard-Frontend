import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { WEBHOOK_PERMISSIONS } from './webhooks.permissions';

/**
 * Three screens over the five admin endpoints.
 *
 * `createCrudRoutes` is deliberately **not** used: there is no
 * single-webhook show route, no create and no edit — the only writes are the
 * `block` / `unblock` kill-switch, and both are dialogs launched from the list.
 *
 * All three routes are gated on `webhook-deliveries.show`; that one key covers
 * `index`, `deliveries` and `delivery` in the controller constructor. The
 * write keys gate the row actions, not the routes.
 *
 * `deliveries` is declared before the two-id detail route for readability
 * only — the paths cannot collide (one segment versus three).
 */
export const webhooksRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/webhook-list/webhook-list.component').then(
        (module) => module.WebhookListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WEBHOOK_PERMISSIONS.show,
      title: 'webhooks.list.title',
      breadcrumb: 'webhooks.title',
    },
  },
  {
    path: 'deliveries',
    loadComponent: () =>
      import('./pages/webhook-delivery-list/webhook-delivery-list.component').then(
        (module) => module.WebhookDeliveryListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WEBHOOK_PERMISSIONS.show,
      title: 'webhooks.deliveries.list.title',
      breadcrumb: 'webhooks.deliveries.title',
    },
  },
  {
    // Both ids are required by the endpoint — the delivery is scoped by
    // `tenant_webhook_id` AND `public_id`, so a UUID alone cannot resolve one.
    path: ':webhookId/deliveries/:deliveryId',
    loadComponent: () =>
      import('./pages/webhook-delivery-detail/webhook-delivery-detail.component').then(
        (module) => module.WebhookDeliveryDetailComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: WEBHOOK_PERMISSIONS.show,
      title: 'webhooks.deliveries.detail.title',
      breadcrumb: 'webhooks.deliveries.detail.title',
    },
  },
];
