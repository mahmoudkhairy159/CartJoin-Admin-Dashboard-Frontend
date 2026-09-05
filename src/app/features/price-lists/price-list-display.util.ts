import { I18nService } from '@core/i18n/i18n.service';
import { PriceList } from '@domain/models/price-list.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Boolean chip copy. **This module declares no enums at all**, so there is no
 * generated label map to import — `is_active` is a plain `(bool)` cast in
 * `PriceListResource`. The shared `status.active`/`status.inactive` copy is
 * reused rather than inventing a parallel vocabulary.
 */
export function priceListActiveLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('status.active'),
    0: i18n.instant('status.inactive'),
  };
}

/** `0 | 1` is exactly the shape `status-chip` derives its polarity from. */
export function booleanChipValue(value: boolean | null | undefined): 0 | 1 {
  return value ? 1 : 0;
}

export function priceListActiveVariant(value: boolean | null | undefined): StatusChipVariant {
  return value ? 'success' : 'danger';
}

/**
 * ⚠ PL-OPEN-1 — `PriceListResource` serializes **`tenant_id` only**. The
 * controller eager-loads `tenant`, but the (Tenant-namespace) resource the
 * admin surface reuses never emits the object, unlike this module's own
 * `Admin\UserGroup\UserGroupResource`. So the owning-tenant column depends on
 * the session-cached `TenantLookup`, exactly like Payments, and degrades to
 * `#id` rather than an empty cell.
 */
export function priceListTenantName(record: PriceList, lookupName: string | undefined): string {
  return record.tenant?.name?.trim() || lookupName?.trim() || `#${record.tenant_id}`;
}

/**
 * `currency_code` is `whenLoaded('currency', fn () => $this->currency->code)` —
 * a bare code string. Both `indexWith()` and `showWith()` load `currency`, so
 * it is normally present; `#id` covers a `whenLoaded` elision.
 */
export function priceListCurrencyLabel(record: PriceList, lookupName?: string): string {
  return (
    record.currency_code?.trim() ||
    lookupName?.trim() ||
    (record.currency_id ? `#${record.currency_id}` : '')
  );
}
