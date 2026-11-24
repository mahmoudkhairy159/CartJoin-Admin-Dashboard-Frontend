import { FaqPayload } from '@domain/models/faq.model';

export interface FaqFormValue {
  tenant_id: number | null;
  faq_category_id: number | null;
  en: {
    question: string;
    answer: string;
  };
  ar: {
    question: string;
    answer: string;
  };
  sort_order: number | null;
  is_active: boolean;
}

export function toFaqPayload(
  value: FaqFormValue,
  options: {
    includeTenant: boolean;
    includeCategory: boolean;
  },
): FaqPayload {
  const payload: FaqPayload = {
    en: {
      question: value.en.question.trim(),
      answer: value.en.answer.trim(),
    },
    ar: {
      question: value.ar.question.trim(),
      answer: value.ar.answer.trim(),
    },
    ...(value.sort_order === null ? {} : { sort_order: value.sort_order }),
    is_active: value.is_active ? 1 : 0,
  };

  if (options.includeTenant && value.tenant_id !== null) {
    payload.tenant_id = value.tenant_id;
  }

  if (options.includeCategory) {
    payload.faq_category_id = value.faq_category_id;
  }

  return payload;
}
