import { CurrencyPayload } from '@domain/models/currency.model';

export interface CurrencyFormValue {
  en: { name: string };
  ar: { name: string };
  code: string;
  symbol: string | null;
  exchange_rate: string | null;
  is_active: boolean;
}

export function toCurrencyPayload(value: CurrencyFormValue): CurrencyPayload {
  return {
    en: { name: value.en.name.trim() },
    ar: { name: value.ar.name.trim() },
    code: value.code.trim().toUpperCase(),
    symbol: value.symbol?.trim() || null,
    exchange_rate: value.exchange_rate?.trim() || null,
    is_active: value.is_active ? 1 : 0,
  };
}

