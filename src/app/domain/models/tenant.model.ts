import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { TenantOwner } from './tenant-admin.model';
import { WorkingHour } from './working-hours.model';

export interface TenantTranslation {
  locale: 'en' | 'ar';
  name: string;
  slug: string;
}

/**
 * One row of `GET /tenants`. `indexSelected()` never selects the `email`,
 * `phone` or `updated_at` columns, so those keys serialize as `null` on every
 * row — they are omitted from the type entirely so no component can read them
 * by accident (R-001). They are detail-only fields.
 */
export interface TenantListItem {
  id: number;
  code: string | null;
  type: TenantTypeEnum;
  is_active: 0 | 1;
  image_url: string | null;
  name: string;
  slug: string;
  created_at: string;
  users_count: number;
}

/**
 * `GET /tenants/{id}` eager-loads `workingHours.slots` and `owners`, so those
 * two `whenLoaded()` branches arrive on show. They remain optional here because
 * list payloads use the same base type without either relation. The remaining
 * branches (`working_days`, `day_off`, `tenant_admins`, `created_by`, and
 * `updated_by`) are still not loaded by the platform-admin controller.
 *
 * `translations` is NOT behind a `whenLoaded()` — it arrives unconditionally
 * (R-002) and is what lets the edit form pre-fill both locale names.
 */
export interface Tenant extends TenantListItem {
  email: string | null;
  phone: string;
  updated_at: string;
  translations: TenantTranslation[];
  working_hours?: WorkingHour[];
  owners?: TenantOwner[];
}
