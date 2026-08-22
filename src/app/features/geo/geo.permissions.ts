import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Every permission key the geo feature routes or gates on, declared once.
 *
 * Three sibling resources, five keys each, and **no shared "geo" key** — the
 * backend registers `countries.*`, `states.*` and `cities.*` as three
 * independent ACL groups (`Modules/Area/config/acl.php`), so an operator may
 * hold `countries.show` and nothing else. Nothing here may be derived by string
 * manipulation: permission keys are opaque.
 */
export const COUNTRY_PERMISSIONS = {
  show: 'countries.show',
  create: 'countries.create',
  update: 'countries.update',
  destroy: 'countries.destroy',
  export: 'countries.export',
} as const satisfies Record<string, PermissionKey>;

export const STATE_PERMISSIONS = {
  show: 'states.show',
  create: 'states.create',
  update: 'states.update',
  destroy: 'states.destroy',
  export: 'states.export',
} as const satisfies Record<string, PermissionKey>;

export const CITY_PERMISSIONS = {
  show: 'cities.show',
  create: 'cities.create',
  update: 'cities.update',
  destroy: 'cities.destroy',
  export: 'cities.export',
} as const satisfies Record<string, PermissionKey>;

/** The three `show` keys, for hiding the whole nav group when none is held. */
export const GEO_SHOW_PERMISSIONS = [
  COUNTRY_PERMISSIONS.show,
  STATE_PERMISSIONS.show,
  CITY_PERMISSIONS.show,
] as const satisfies readonly PermissionKey[];
