import { I18nService } from '@core/i18n/i18n.service';
import { PriceList, PriceListEffectiveState } from '@domain/models/price-list.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

type PriceListDisplayState = PriceListEffectiveState | 'enabled';

export function priceListStateLabels(i18n: I18nService): Record<PriceListDisplayState, string> {
  return {
    review_required: i18n.instant('priceLists.states.reviewRequired'),
    disabled: i18n.instant('priceLists.states.disabled'),
    scheduled: i18n.instant('priceLists.states.scheduled'),
    live: i18n.instant('priceLists.states.live'),
    expired: i18n.instant('priceLists.states.expired'),
    enabled: i18n.instant('priceLists.states.enabled'),
  };
}

export function priceListState(record: PriceList): PriceListDisplayState {
  return record.effective_state ?? (record.is_active ? 'enabled' : 'disabled');
}

const stateVariants: Readonly<Record<PriceListDisplayState, StatusChipVariant>> = {
  review_required: 'warning',
  scheduled: 'info',
  live: 'success',
  expired: 'muted',
  disabled: 'neutral',
  enabled: 'neutral',
};

export function priceListStateVariant(record: PriceList): StatusChipVariant {
  return stateVariants[priceListState(record)];
}

export function priceListTenantName(
  record: PriceList,
  lookupName: () => string | undefined,
): string {
  return (
    record.tenant_name?.trim() ||
    record.tenant?.name?.trim() ||
    lookupName()?.trim() ||
    `#${record.tenant_id}`
  );
}

export function priceListCurrencyLabel(record: PriceList, lookupName?: string): string {
  return (
    record.currency_code?.trim() ||
    lookupName?.trim() ||
    (record.currency_id ? `#${record.currency_id}` : '')
  );
}
