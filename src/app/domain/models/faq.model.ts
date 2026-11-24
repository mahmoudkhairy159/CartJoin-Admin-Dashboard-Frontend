import { TranslationMap } from '@shared/utils/translations';

interface FaqTranslationFields {
  question: string | null;
  answer: string | null;
}

type FaqTranslations = TranslationMap<FaqTranslationFields>;

interface FaqCategorySummary {
  id: number;
  name: string;
}

export interface FaqListItem {
  id: number;
  faq_category_id: number | null;
  question: string;
  answer: string;
  sort_order: number | null;
  faq_category?: FaqCategorySummary | null;
  tenant_id: number;
  /** Present when the admin controller eager-loads `tenant` (index and show). */
  tenant_name?: string | null;
  is_active: 0 | 1;
  created_at: string;
  updated_at: string | null;
}

/**
 * `show` returns the full `FaqResource`; list rows come from
 * `ShortFaqResource`, which omits `translations`. Keeping the field on the
 * detail type only stops list code from reading one that is never sent.
 */
export interface FaqDetail extends FaqListItem {
  translations: FaqTranslations;
  translation_status?: { en: boolean; ar: boolean };
}

interface FaqLocalePayload {
  question: string;
  answer: string;
}

export interface FaqPayload {
  en: FaqLocalePayload;
  ar: FaqLocalePayload;
  sort_order?: number | null;
  faq_category_id?: number | null;
  tenant_id?: number;
  is_active: 0 | 1;
}

interface FaqCategoryTranslationFields {
  name: string | null;
  slug: string | null;
}

type FaqCategoryTranslations = TranslationMap<FaqCategoryTranslationFields>;

export interface FaqCategoryListItem {
  id: number;
  name: string;
  slug: string;
  tenant_id: number;
  /** Present when the admin controller eager-loads `tenant` (index and show). */
  tenant_name?: string | null;
  sort_order: number | null;
  is_active: 0 | 1;
  faqs_count?: number | null;
  is_general?: boolean;
  created_at: string;
  updated_at: string | null;
}

/** See {@link FaqDetail} — `ShortFaqCategoryResource` omits `translations`. */
export interface FaqCategoryDetail extends FaqCategoryListItem {
  translations: FaqCategoryTranslations;
  translation_status?: { en: boolean; ar: boolean };
}

export interface FaqCategoryPayload {
  en: { name: string };
  ar: { name: string };
  sort_order?: number | null;
  tenant_id?: number;
  is_active: 0 | 1;
}
