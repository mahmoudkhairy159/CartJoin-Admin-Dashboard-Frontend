import { FaqCategoryPayload } from '@domain/models/faq.model';

export interface FaqCategoryFormValue {
  tenant_id: number | null;
  en: {
    name: string;
  };
  ar: {
    name: string;
  };
  sort_order: number | null;
  is_active: boolean;
}

export function toFaqCategoryPayload(
  value: FaqCategoryFormValue,
  includeTenant: boolean,
): FaqCategoryPayload {
  const payload: FaqCategoryPayload = {
    en: { name: value.en.name.trim() },
    ar: { name: value.ar.name.trim() },
    ...(value.sort_order === null ? {} : { sort_order: value.sort_order }),
    is_active: value.is_active ? 1 : 0,
  };

  if (includeTenant && value.tenant_id !== null) {
    payload.tenant_id = value.tenant_id;
  }

  return payload;
}
