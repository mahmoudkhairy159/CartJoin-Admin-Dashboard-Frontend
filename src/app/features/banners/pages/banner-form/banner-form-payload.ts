import { BannerCreatePayload, BannerUpdatePayload } from '@domain/models/banner.model';
import { BannerPlacement } from '@domain/enums/banner-placement';
import { toBackendDateTime } from '@shared/utils/date-time-parts';
import { normalizeOptionalText } from '@shared/utils/text';

/** Shape of `bannerForm.getRawValue()`. Schedule fields are `YYYY-MM-DD` + `HH:mm` pairs. */
export interface BannerFormValue {
  tenant_id: number | null;
  en: { title: string; subtitle: string; description: string };
  ar: { title: string; subtitle: string; description: string };
  link_url: string;
  link_target: '_self' | '_blank';
  placement: BannerPlacement;
  sort_order: number | null;
  is_active: boolean;
  starts_at_date: string;
  starts_at_time: string;
  ends_at_date: string;
  ends_at_time: string;
}

export type BannerScheduleFields = Pick<
  BannerFormValue,
  'starts_at_date' | 'starts_at_time' | 'ends_at_date' | 'ends_at_time'
>;

export function toBannerCreatePayload(
  value: BannerFormValue,
  files: { image: File | null; mobile_image: File | null },
): BannerCreatePayload {
  const payload: BannerCreatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    tenant_id: requiredTenant(value.tenant_id),
    placement: value.placement,
    link_url: normalizeOptionalText(value.link_url),
    link_target: value.link_target,
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
    starts_at: toBackendDateTime(value.starts_at_date, value.starts_at_time),
    ends_at: toBackendDateTime(value.ends_at_date, value.ends_at_time),
  };
  appendFiles(payload, files);
  return payload;
}

/** `tenant_id` never travels on update — not in `UpdateBannerRequest`. */
export function toBannerUpdatePayload(
  value: BannerFormValue,
  files: { image: File | null; mobile_image: File | null },
  initialSchedule: BannerScheduleFields | undefined,
): BannerUpdatePayload {
  const payload: BannerUpdatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    placement: value.placement,
    link_url: normalizeOptionalText(value.link_url),
    link_target: value.link_target,
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
  };
  // Preserve the full persisted timestamp when a minute-precision picker did not change.
  if (
    value.starts_at_date !== initialSchedule?.starts_at_date ||
    value.starts_at_time !== initialSchedule?.starts_at_time
  ) {
    payload.starts_at = toBackendDateTime(value.starts_at_date, value.starts_at_time);
  }
  if (
    value.ends_at_date !== initialSchedule?.ends_at_date ||
    value.ends_at_time !== initialSchedule?.ends_at_time
  ) {
    payload.ends_at = toBackendDateTime(value.ends_at_date, value.ends_at_time);
  }
  appendFiles(payload, files);
  return payload;
}

function appendFiles(
  payload: BannerCreatePayload | BannerUpdatePayload,
  files: { image: File | null; mobile_image: File | null },
): void {
  if (files.image) {
    payload.image = files.image;
  }
  if (files.mobile_image) {
    payload.mobile_image = files.mobile_image;
  }
}

function toLocalePayload(value: { title: string; subtitle: string; description: string }) {
  return {
    title: value.title.trim(),
    subtitle: normalizeOptionalText(value.subtitle),
    description: normalizeOptionalText(value.description),
  };
}

function requiredTenant(tenantId: number | null): number {
  if (tenantId === null) {
    throw new Error('A tenant must be selected before the payload is built.');
  }
  return tenantId;
}
