import { LatLng } from '@core/maps/geocoding.service';
import { GeoLevel } from '@domain/models/geo.model';
import { GeoPayload } from '../../services/geo-resource.service';

/** The raw value of the shared geo form, before it is shaped for a level. */
export interface GeoFormValue {
  en: { name: string };
  ar: { name: string };
  code: string;
  phone_code: string;
  timezone: string;
  currency_id: number | null;
  country_id: number | null;
  state_id: number | null;
  location: LatLng | null;
  is_active: boolean;
}

/**
 * Shapes the shared form's value into the body a given level accepts.
 *
 * Three details are load-bearing:
 *
 * 1. **Coordinates are sent as strings.** The rules are
 *    `['required','string']` over `DECIMAL(10,7)` columns, so a JSON number is
 *    rejected with "must be a string". The picker holds numbers because the map
 *    does; they are stringified here and nowhere else.
 * 2. **`is_active` is a `0 | 1` tinyint and is required**, not optional and not
 *    a boolean — every create must submit a value.
 * 3. **Only the keys the level actually accepts are emitted.** A `phone_code`
 *    on a state, or a `state_id` on a country, would be ignored by the
 *    platform, but emitting it would make the payload lie about the contract.
 */
export function toGeoPayload(level: GeoLevel, value: GeoFormValue): GeoPayload {
  const shared = {
    en: { name: value.en.name.trim() },
    ar: { name: value.ar.name.trim() },
    longitude: coordinate(value.location?.longitude),
    latitude: coordinate(value.location?.latitude),
    is_active: (value.is_active ? 1 : 0) as 0 | 1,
  };

  switch (level) {
    case 'country':
      return {
        ...shared,
        code: value.code.trim(),
        phone_code: value.phone_code.trim(),
        timezone: value.timezone.trim(),
        currency_id: value.currency_id as number,
      };
    case 'state':
      return {
        ...shared,
        country_id: value.country_id as number,
        // The only nullable field in the feature: an empty box means "no code",
        // not an empty string.
        code: value.code.trim() || null,
      };
    case 'city':
      return {
        ...shared,
        country_id: value.country_id as number,
        state_id: value.state_id as number,
      };
  }
}

/**
 * A picked coordinate as the platform wants it.
 *
 * Returns `''` for a missing value rather than throwing: the control is
 * `required`, so an empty submit is stopped by the form long before this, and a
 * throw here would turn a validation problem into a crash.
 */
function coordinate(value: number | undefined): string {
  return value === undefined ? '' : String(value);
}
