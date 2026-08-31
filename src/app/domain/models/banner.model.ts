import { BannerPlacement } from '@domain/enums/banner-placement';
import { TenantRef } from './tenant-ref.model';

export interface BannerTranslation {
  locale: 'en' | 'ar';
  title: string;
  slug: string;
  subtitle: string | null;
  description: string | null;
}

export interface Banner {
  id: number;
  tenant_id: number;
  image: string | null;
  image_url: string | null;
  mobile_image: string | null;
  mobile_image_url: string | null;
  link_url: string | null;
  link_target: '_self' | '_blank' | '_parent' | '_top' | null;
  placement: BannerPlacement;
  placement_label: string;
  placement_key: string;
  sort_order: number;
  is_active: 0 | 1 | boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  tenant?: TenantRef;
  translations: BannerTranslation[];
}

export interface BannerPayload {
  tenant_id?: number;
  en: BannerLocalePayload;
  ar: BannerLocalePayload;
  link_url: string | null;
  link_target: '_self' | '_blank' | '_parent' | '_top';
  placement: BannerPlacement;
  sort_order: number | null;
  is_active: 0 | 1;
  starts_at: string | null;
  ends_at: string | null;
}

export interface BannerLocalePayload {
  title: string;
  subtitle: string | null;
  description: string | null;
}
