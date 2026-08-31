import { FlashSaleStatus } from '@domain/enums/flash-sale-status';
import { TenantRef } from './tenant-ref.model';

export interface FlashSale {
  id: number;
  tenant_id: number;
  name: string;
  slug: string;
  description: string | null;
  status: FlashSaleStatus;
  status_label: string;
  starts_at: string | null;
  ends_at: string | null;
  image_url: string | null;
  created_at: string | null;
  updated_at: string | null;
  tenant?: TenantRef;
  products_count?: number;
}

export interface FlashSalePayload {
  en?: FlashSaleLocalePayload;
  ar?: FlashSaleLocalePayload;
  name?: Record<'en' | 'ar', string>;
  description?: Record<'en' | 'ar', string | null>;
  slug?: Record<'en' | 'ar', string | null>;
  starts_at: string | null;
  ends_at: string | null;
}

export interface FlashSaleLocalePayload {
  name: string;
  slug: string | null;
  description: string | null;
}
