import { TaxPayload } from '@domain/models/tax.model';

export interface TaxFormValue {
  tenant_id: number | null;
  country_id: number | null;
  code: string;
  rate: string;
  is_active: boolean;
  en: { name: string };
  ar: { name: string };
}

/**
 * Both ids are `Validators.required`, so `submit()` cannot reach this function
 * with either unset — the casts re-state that guarantee rather than widening
 * the payload type the backend rejects.
 */
export function toTaxPayload(value: TaxFormValue): TaxPayload {
  return {
    tenant_id: value.tenant_id as number,
    country_id: value.country_id as number,
    code: value.code.trim(),
    rate: value.rate.trim(),
    is_active: value.is_active ? 1 : 0,
    en: { name: value.en.name.trim() },
    ar: { name: value.ar.name.trim() },
  };
}

