import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Platform-admin grants for shopper account management.
 *
 * Exactly the six keys `Modules/User/config/acl.php` defines. Both
 * `toggle-is-active` and `restore-account` are gated server-side by
 * `users.update` (`UserController` middleware) — there is no `users.toggle`
 * or `users.restore` key, so none is declared here.
 */
export const USERS_PERMISSIONS = {
  show: 'users.show',
  create: 'users.create',
  update: 'users.update',
  destroy: 'users.destroy',
  export: 'users.export',
  import: 'users.import',
} as const satisfies Record<string, PermissionKey>;
