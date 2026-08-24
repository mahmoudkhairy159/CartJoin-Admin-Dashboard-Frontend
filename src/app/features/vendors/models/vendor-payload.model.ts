/** `{locale}.name`/`description` — one entry per supported locale. */
export interface VendorLocaleNames {
  en: { name: string; description?: string | null };
  ar: { name: string; description?: string | null };
}

export interface VendorCreatePayload extends VendorLocaleNames {
  slug?: string | null;
  email: string;
  phone?: string | null;
  website?: string | null;
  is_active?: 0 | 1 | null;
  logo?: File;
}

export type VendorUpdatePayload = VendorCreatePayload;

export interface ImportVendorsPayload {
  file: File;
  chunk_size?: number;
  override?: 0 | 1;
}
