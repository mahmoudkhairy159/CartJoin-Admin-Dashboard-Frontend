import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/SupportTicket/config/acl.php:8-21` — exactly three keys, each bound
 * to its own controller middleware (`SupportTicketController.php:32-34`):
 *
 * - `show` guards **both** `index` and `show`;
 * - `update` guards the single write;
 * - `export` is its **own** key — unlike Brands, where the toggle reuses
 *   `brands.update`.
 *
 * There is deliberately no `create` or `destroy`: the admin route file declares
 * neither (support-tickets.md "Endpoints").
 */
export const SUPPORT_TICKET_PERMISSIONS = {
  show: 'support-tickets.show',
  update: 'support-tickets.update',
  reply: 'support-tickets.reply',
  assign: 'support-tickets.assign',
  transition: 'support-tickets.transition',
  escalate: 'support-tickets.escalate',
  export: 'support-tickets.export',
} as const satisfies Record<string, PermissionKey>;
