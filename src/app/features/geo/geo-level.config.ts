import { PermissionKey } from '@core/authorization/permission-keys';
import { GeoLevel } from '@domain/models/geo.model';
import {
  CITY_FILTER_SPEC,
  COUNTRY_FILTER_SPEC,
  GeoFilterSpec,
  STATE_FILTER_SPEC,
} from './models/geo-filters.model';
import { CITY_PERMISSIONS, COUNTRY_PERMISSIONS, STATE_PERMISSIONS } from './geo.permissions';

/**
 * Everything that differs between countries, states and cities, in one table.
 *
 * The three levels are the same screen three times over: same envelope, same
 * paging, same filters mechanism, same message-only writes, same toggle, same
 * synchronous export. Writing three list components, three forms and three
 * detail screens would be nine files of near-identical code — exactly the
 * copy-pasted feature logic Principle I forbids — so the screens are written
 * once and read their differences from here, keyed by the `geoLevel` on the
 * route.
 *
 * What genuinely differs is small and entirely declarative: the route segment,
 * the i18n namespace, the permission set, the filter spec, and which of
 * `code` / `phone_code` / `country_id` / `state_id` the form shows.
 */
export interface GeoLevelConfig {
  level: GeoLevel;
  /** URL segment under `/geo`, and the plural used in test ids. */
  route: 'countries' | 'states' | 'cities';
  /** i18n key prefix: `geo.country.*`, `geo.state.*`, `geo.city.*`. */
  namespace: `geo.${GeoLevel}`;
  permissions: {
    show: PermissionKey;
    create: PermissionKey;
    update: PermissionKey;
    destroy: PermissionKey;
    export: PermissionKey;
  };
  /**
   * This level's filter declaration. Typed as the union rather than one
   * concrete `FilterSpec` because the three levels genuinely declare different
   * key sets; the list controller only ever iterates the spec's own keys, so
   * the narrowest honest type is the union.
   */
  filterSpec: GeoFilterSpec;
  /** Which write fields this level's form renders. */
  fields: {
    /** ISO-style code. Required on countries, optional on states, absent on cities. */
    code: 'required' | 'optional' | 'none';
    phoneCode: boolean;
    country: boolean;
    state: boolean;
  };
  /** Filename prefix for the synchronous export download. */
  exportPrefix: string;
  /** Icon used by the detail header and the empty state. */
  icon: string;
}

const COUNTRY_CONFIG: GeoLevelConfig = {
  level: 'country',
  route: 'countries',
  namespace: 'geo.country',
  permissions: COUNTRY_PERMISSIONS,
  filterSpec: COUNTRY_FILTER_SPEC,
  fields: { code: 'required', phoneCode: true, country: false, state: false },
  exportPrefix: 'countries_export',
  icon: 'ri-earth-line',
};

const STATE_CONFIG: GeoLevelConfig = {
  level: 'state',
  route: 'states',
  namespace: 'geo.state',
  permissions: STATE_PERMISSIONS,
  filterSpec: STATE_FILTER_SPEC,
  fields: { code: 'optional', phoneCode: false, country: true, state: false },
  exportPrefix: 'states_export',
  icon: 'ri-map-2-line',
};

const CITY_CONFIG: GeoLevelConfig = {
  level: 'city',
  route: 'cities',
  namespace: 'geo.city',
  permissions: CITY_PERMISSIONS,
  filterSpec: CITY_FILTER_SPEC,
  fields: { code: 'none', phoneCode: false, country: true, state: true },
  exportPrefix: 'cities_export',
  icon: 'ri-building-2-line',
};

export const GEO_LEVEL_CONFIGS: Readonly<Record<GeoLevel, GeoLevelConfig>> = {
  country: COUNTRY_CONFIG,
  state: STATE_CONFIG,
  city: CITY_CONFIG,
};

/** Resolves a level's configuration, defaulting to countries for a malformed route. */
export function geoLevelConfig(level: string | null | undefined): GeoLevelConfig {
  return GEO_LEVEL_CONFIGS[level as GeoLevel] ?? COUNTRY_CONFIG;
}
