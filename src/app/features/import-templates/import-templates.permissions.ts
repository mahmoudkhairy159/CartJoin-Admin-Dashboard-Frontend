import { PermissionKey } from '@core/authorization/permission-keys';

/** The Admin catalog and download both require this grant. */
export const IMPORT_TEMPLATE_PERMISSIONS = {
  show: 'import-templates.show',
} as const satisfies Record<string, PermissionKey>;
