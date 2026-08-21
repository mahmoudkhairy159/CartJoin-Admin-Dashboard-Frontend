import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';

/** `{locale}.name` — one entry per supported locale, mirrored from StoreTenantRequest. */
export interface TenantLocaleNames {
  en: { name: string };
  ar: { name: string };
}

export interface TenantCreatePayload extends TenantLocaleNames {
  type: TenantTypeEnum;
  is_active: 0 | 1;
  phone: string;
  /** Create-only: nullable, unique, max 255 — never sent on update (FR-021). */
  code?: string;
  email?: string | null;
  image?: File;
}

/**
 * Identical to create minus `code`, which has no rule in
 * `UpdateTenantRequest` and no path to change after creation. The type never
 * declares it, and the service strips it from stale input besides.
 */
export type TenantUpdatePayload = Omit<TenantCreatePayload, 'code'>;

export interface ImportTenantsPayload {
  file: File;
  chunk_size?: number;
  override?: 0 | 1;
}
