/** `{locale}.name`/`description` — one entry per supported locale. */
interface VendorLocaleNames {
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
