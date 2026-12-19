import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { NOTIFICATION_PERMISSIONS } from './notifications.permissions';

const loadList = () =>
  import('./pages/notification-list/notification-list.component').then(
    (module) => module.NotificationListComponent,
  );
const loadBroadcast = () =>
  import('./pages/notification-broadcast/notification-broadcast.component').then(
    (module) => module.NotificationBroadcastComponent,
  );
const loadInbox = () =>
  import('./pages/notification-inbox/notification-inbox.component').then(
    (module) => module.NotificationInboxComponent,
  );
const loadDetail = () =>
  import('./pages/notification-detail/notification-detail.component').then(
    (module) => module.NotificationDetailComponent,
  );
const loadEdit = () =>
  import('./pages/notification-edit/notification-edit.component').then(
    (module) => module.NotificationEditComponent,
  );

/**
 * Mounted at `/notifications`.
 *
 * `broadcast` and `inbox` are declared **before** `:id`. The backend orders its
 * own route file the same way and additionally constrains the wildcard with
 * `->whereNumber('id')`; Angular's router has no such constraint, so this
 * ordering is the only thing stopping `/notifications/inbox` from matching the
 * detail route with `id = 'inbox'`.
 *
 * `inbox` carries **no `permission`** and no `permissionGuard`: `GET
 * /me/notifications` is absent from every `->only([...])` in the controller
 * constructor, so it is authenticated-only. Adding a guard here would hide an
 * operator's own messages from them.
 *
 * `broadcast` and `:id/edit` carry `unsavedChangesGuard` — a composed broadcast
 * and a half-edited repair are both worth a confirmation before they are
 * thrown away.
 */
const loadCampaigns = () =>
  import('./pages/notification-campaigns/notification-campaigns.component').then(
    (module) => module.NotificationCampaignsComponent,
  );

export const notificationRoutes: Routes = [
  {
    path: 'campaigns/:id/edit',
    loadComponent: loadBroadcast,
    canMatch: [
      permissionGuard,
      () =>
        inject(PermissionService).has(
          inject(SessionStore).admin()?.role,
          'notification-campaigns.show',
        ),
    ],
    canDeactivate: [unsavedChangesGuard],
    data: { permission: 'notification-campaigns.manage', title: 'notifications.campaign.edit' },
  },
  {
    path: 'campaigns/:id',
    loadComponent: loadCampaigns,
    canMatch: [permissionGuard],
    data: { permission: 'notification-campaigns.show', title: 'notifications.campaign.history' },
  },
  {
    path: 'campaigns',
    loadComponent: loadCampaigns,
    canMatch: [permissionGuard],
    data: { permission: 'notification-campaigns.show', title: 'notifications.campaign.history' },
  },
  {
    path: '',
    loadComponent: loadList,
    canMatch: [permissionGuard],
    data: {
      permission: NOTIFICATION_PERMISSIONS.show,
      title: 'notifications.list.title',
      breadcrumb: 'notifications.title',
    },
  },
  {
    // MUST stay above ':id'.
    path: 'broadcast',
    loadComponent: loadBroadcast,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: ['notifications.send', 'notification-campaigns.manage'],
      title: 'notifications.broadcast.title',
      breadcrumb: 'notifications.broadcast.title',
    },
  },
  {
    // MUST stay above ':id'. Deliberately unguarded — auth only.
    path: 'inbox',
    loadComponent: loadInbox,
    data: {
      title: 'notifications.inbox.title',
      breadcrumb: 'notifications.inbox.title',
    },
  },
  {
    path: ':id',
    loadComponent: loadDetail,
    canMatch: [permissionGuard],
    data: {
      permission: NOTIFICATION_PERMISSIONS.show,
      title: 'notifications.detail.title',
      breadcrumb: 'notifications.detail.title',
    },
  },
  {
    path: ':id/edit',
    loadComponent: loadEdit,
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: NOTIFICATION_PERMISSIONS.update,
      title: 'notifications.edit.title',
      breadcrumb: 'notifications.edit.title',
    },
  },
];
