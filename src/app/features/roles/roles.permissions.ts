import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Every permission key the roles feature routes or gates on, declared once.
 * Previously `roles.show` alone appeared in app.routes.ts, roles.routes.ts and
 * role-list.component.ts — three edit sites per feature, 54 features to go.
 *
 * Keys are opaque strings (hard rule 8) and come from the generated union
 * (hard rule 7); `satisfies` is what proves they still exist after codegen.
 */
export const ROLE_PERMISSIONS = {
  show: 'roles.show',
  create: 'roles.create',
  update: 'roles.update',
  destroy: 'roles.destroy',
} as const satisfies Record<string, PermissionKey>;
