import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { TranslationMap } from '@shared/utils/translations';
import { BannerPlacement } from '@domain/enums/banner-placement';

/** `BannerTranslation` fields — title/subtitle/description/slug per locale. */
interface BannerTranslationFields {
  title: string | null;
  subtitle: string | null;
  description: string | null;
  slug: string | null;
}

type BannerTranslations = TranslationMap<BannerTranslationFields>;

export type BannerScheduleState = 'draft' | 'scheduled' | 'live' | 'ended' | 'paused';

/**
 * One row shape for list **and** detail (`BannerResource` backs both).
 * `tenant` is declared `whenLoaded` but the admin controller eager-loads only
 * `['translations']` — so `tenant` is absent everywhere and the owning-tenant
 * column resolves client-side from the dropdown cache (same as Brands).
 */
export interface Banner {
  id: number;
  tenant_id: number;
  /** Raw S3 storage keys — never render as URLs. */
  image?: string | null;
  image_url: string | null;
  image_variants?: readonly ImageSource[];
  mobile_image?: string | null;
  mobile_image_url: string | null;
  mobile_image_variants?: readonly ImageSource[];
  link_url: string | null;
  link_target: '_self' | '_blank' | '_parent' | '_top' | null;
  placement: BannerPlacement;
  placement_label?: string;
  placement_key?: string;
  sort_order: number | null;
  is_active: 0 | 1;
  published_is_active?: boolean | null;
  schedule_state?: BannerScheduleState;
  has_unpublished_changes?: boolean;
  /** ISO-8601 with offset; nullable. */
  starts_at: string | null;
  ends_at: string | null;
  updated_at: string | null;
  created_at: string | null;
  translations?: BannerTranslations;
}

interface BannerLocalePayload {
  title: string;
  subtitle?: string | null;
  description?: string | null;
}

/**
 * `tenant_id` required on create (admin carve-out), absent on update.
 * `image`/`mobile_image` are optional direct-multipart files; when either is
 * present the whole payload goes as FormData.
 */
export interface BannerCreatePayload {
  en: BannerLocalePayload;
  ar: BannerLocalePayload;
  tenant_id: number;
  image?: File;
  mobile_image?: File;
  link_url?: string | null;
  link_target?: '_self' | '_blank' | '_parent' | '_top' | null;
  placement: BannerPlacement;
  sort_order?: number | null;
  is_active: 0 | 1;
  starts_at?: string | null;
  ends_at?: string | null;
}

export type BannerUpdatePayload = Omit<BannerCreatePayload, 'tenant_id'>;
