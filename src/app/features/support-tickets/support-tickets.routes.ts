import { Routes } from '@angular/router';

import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { SUPPORT_TICKET_PERMISSIONS } from './support-tickets.permissions';

/**
 * Two routes. The standard four-route feature shape does not apply: the backend
 * exposes neither a create nor a standalone edit surface — tickets are raised by
 * customers through the `user-api` guard and no admin route deletes one.
 *
 * The moderation form (response, status, priority, assignee) therefore lives
 * **inline on the detail screen**, which is why `unsavedChangesGuard` is
 * attached to the detail route itself rather than to a separate `:id/edit`.
 * That is the one deliberate deviation from the plan's route shape here.
 */
export const supportTicketsRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/support-ticket-list/support-ticket-list.component').then(
        (module) => module.SupportTicketListComponent,
      ),
    canMatch: [permissionGuard],
    data: {
      permission: SUPPORT_TICKET_PERMISSIONS.show,
      title: 'supportTickets.list.title',
      breadcrumb: 'supportTickets.title',
    },
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/support-ticket-detail/support-ticket-detail.component').then(
        (module) => module.SupportTicketDetailComponent,
      ),
    canMatch: [permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: {
      permission: SUPPORT_TICKET_PERMISSIONS.show,
      title: 'supportTickets.detail.title',
      breadcrumb: 'supportTickets.detail.title',
    },
  },
];
