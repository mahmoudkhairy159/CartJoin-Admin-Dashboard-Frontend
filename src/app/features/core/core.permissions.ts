import { PermissionKey } from '@core/authorization/permission-keys';

export const CONFIG_PERMISSIONS = {
  show: 'configs.show',
  update: 'configs.update',
} as const satisfies Readonly<Record<'show' | 'update', PermissionKey>>;

export const TAG_PERMISSIONS = {
  show: 'tags.show',
  create: 'tags.create',
  update: 'tags.update',
  destroy: 'tags.destroy',
} as const satisfies Readonly<Record<'show' | 'create' | 'update' | 'destroy', PermissionKey>>;

export const COLOR_PERMISSIONS = {
  show: 'colors.show',
  create: 'colors.create',
  update: 'colors.update',
  destroy: 'colors.destroy',
} as const satisfies Readonly<Record<'show' | 'create' | 'update' | 'destroy', PermissionKey>>;

export const CORE_SHOW_PERMISSIONS = [
  CONFIG_PERMISSIONS.show,
  TAG_PERMISSIONS.show,
  COLOR_PERMISSIONS.show,
] as const satisfies readonly PermissionKey[];
