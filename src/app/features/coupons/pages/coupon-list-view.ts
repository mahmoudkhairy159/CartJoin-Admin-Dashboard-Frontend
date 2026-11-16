import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { I18nService } from '@core/i18n/i18n.service';
import { CouponType } from '@domain/enums/coupon-type';
import { Coupon } from '@domain/models/coupon.model';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';

/** Generated-enum chip maps — never the server `_label` fields. */
export function couponTypeLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return withEnumColors(CouponType, {
    [CouponType.PERCENTAGE]: i18n.instant('coupons.type.percentage'),
    [CouponType.FIXED]: i18n.instant('coupons.type.fixed'),
    [CouponType.FREE_SHIPPING]: i18n.instant('coupons.type.freeShipping'),
  });
}

export function couponStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('coupons.status.enabled'),
    0: i18n.instant('coupons.status.disabled'),
  };
}

/** `FREE_SHIPPING` coupons carry no meaningful value — render an em dash. */
export function formatCouponValue(coupon: Pick<Coupon, 'type' | 'value'>): string {
  if (coupon.type === CouponType.FREE_SHIPPING) {
    return '—';
  }
  return coupon.type === CouponType.PERCENTAGE ? `${coupon.value}%` : coupon.value;
}

export function couponSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('coupons.sort.field'),
    directionLabel: i18n.instant('coupons.sort.direction'),
    noneLabel: i18n.instant('coupons.sort.none'),
    ascendingLabel: i18n.instant('coupons.sort.ascending'),
    descendingLabel: i18n.instant('coupons.sort.descending'),
    options: [
      { label: i18n.instant('coupons.sort.options.id'), value: 'id' },
      { label: i18n.instant('coupons.sort.options.createdAt'), value: 'created_at' },
      { label: i18n.instant('coupons.sort.options.updatedAt'), value: 'updated_at' },
    ],
  };
}

export function couponColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<Coupon>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'code', header: i18n.instant('coupons.columns.code') },
    {
      reference: (row) => ({ type: 'coupon' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('coupons.columns.name'),
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('coupons.columns.tenant'),
      // Prefer the row's own tenant object (resource emits it); fall back to
      // the cached client-side lookup for older payloads without it.
      cell: (row) => row.tenant?.name ?? tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
    { key: 'type', header: i18n.instant('coupons.columns.type') },
    {
      key: 'value',
      header: i18n.instant('coupons.columns.value'),
      align: 'end',
      cell: (row) => formatCouponValue(row),
    },
    {
      key: 'usage',
      header: i18n.instant('coupons.columns.usage'),
      align: 'end',
      cell: (row) => `${row.used_count} / ${row.usage_limit_global ?? '∞'}`,
    },
    {
      key: 'redemptions_count',
      header: i18n.instant('coupons.columns.redemptions'),
      align: 'end',
      cell: (row) => row.redemptions_count ?? '—',
    },
    { key: 'is_active', header: i18n.instant('coupons.columns.status') },
    {
      key: 'schedule',
      header: i18n.instant('coupons.columns.schedule'),
      cell: (row) => {
        const start = row.starts_at
          ? formatBackendUtcDateTime(row.starts_at, locale, 'shortDate', '…')
          : i18n.instant('coupons.noStart');
        const end = row.ends_at
          ? formatBackendUtcDateTime(row.ends_at, locale, 'shortDate', '…')
          : i18n.instant('coupons.noEnd');
        return `${start} → ${end}`;
      },
    },
    {
      key: 'created_at',
      header: i18n.instant('coupons.columns.createdAt'),
      cell: (row) =>
        row.created_at
          ? formatBackendUtcDateTime(
              row.created_at,
              locale,
              'medium',
              i18n.instant('coupons.emptyValue'),
            )
          : i18n.instant('coupons.emptyValue'),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export function couponFilters(
  i18n: I18nService,
  tenantSource: EntitySelectSource,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('coupons.filters.tenant'),
      source: tenantSource,
    },
    {
      key: 'type',
      label: i18n.instant('coupons.filters.type'),
      options: [
        { label: i18n.instant('coupons.type.percentage'), value: CouponType.PERCENTAGE },
        { label: i18n.instant('coupons.type.fixed'), value: CouponType.FIXED },
        { label: i18n.instant('coupons.type.freeShipping'), value: CouponType.FREE_SHIPPING },
      ],
    },
    {
      key: 'isActive',
      label: i18n.instant('coupons.filters.isActive'),
      options: [
        { label: i18n.instant('coupons.status.enabled'), value: 1 },
        { label: i18n.instant('coupons.status.disabled'), value: 0 },
      ],
    },
    {
      key: 'active',
      label: i18n.instant('coupons.filters.active'),
      options: [
        { label: i18n.instant('coupons.live.activeNow'), value: 1 },
        { label: i18n.instant('coupons.live.notLiveNow'), value: 0 },
      ],
    },
    {
      key: 'expired',
      label: i18n.instant('coupons.filters.expired'),
      options: [
        { label: i18n.instant('coupons.filters.expiredOnly'), value: 1 },
        { label: i18n.instant('coupons.filters.notExpired'), value: 0 },
      ],
    },
    {
      key: 'firstOrderOnly',
      label: i18n.instant('coupons.filters.firstOrderOnly'),
      options: [
        { label: i18n.instant('coupons.firstOrderOnly.yes'), value: 1 },
        { label: i18n.instant('coupons.firstOrderOnly.no'), value: 0 },
      ],
    },
    {
      kind: 'text',
      key: 'valueRange',
      label: i18n.instant('coupons.filters.valueRange'),
      placeholder: i18n.instant('coupons.filters.rangePlaceholder'),
      dir: 'ltr',
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('coupons.filters.dateRange'),
      placeholder: i18n.instant('coupons.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}
