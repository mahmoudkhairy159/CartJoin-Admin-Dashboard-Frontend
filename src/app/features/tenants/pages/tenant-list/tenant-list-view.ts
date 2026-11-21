import { I18nService } from '@core/i18n/i18n.service';
import { TenantTypeEnum, TenantTypeEnumValues } from '@domain/enums/tenant-type-enum';
import { TenantListItem } from '@domain/models/tenant.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export type TenantStatusLabels = Readonly<Record<0 | 1, string>>;
export type TenantTypeLabels = Readonly<Record<TenantTypeEnum, string>>;

export function tenantActiveLabels(i18n: I18nService): TenantStatusLabels {
  return {
    0: i18n.instant('tenants.status.inactive'),
    1: i18n.instant('tenants.status.active'),
  };
}

/** Labels keyed by the generated enum's value, sourced from `tenants.type.<NAME>` (R-009). */
export function tenantTypeLabels(i18n: I18nService): TenantTypeLabels {
  const labels = {} as Record<TenantTypeEnum, string>;
  (Object.keys(TenantTypeEnum) as (keyof typeof TenantTypeEnum)[]).forEach((name) => {
    labels[TenantTypeEnum[name]] = i18n.instant(`tenants.type.${name}`);
  });
  return labels;
}

/**
 * The list leads with the record id, then the identity cell (logo-or-initials
 * plus name). Email and phone are deliberately absent: the index never
 * populates them (R-001) — search still matches both server-side, which the
 * search field's hint notes. No column is sortable (A-001).
 */
export function buildTenantColumns(
  i18n: I18nService,
  locale: string,
  activeLabels: TenantStatusLabels,
): readonly DataTableColumn<TenantListItem>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    { key: 'image', header: i18n.instant('imagePreview.column') },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.id }),
      key: 'identity',
      header: i18n.instant('tenants.list.columns.identity'),
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.id }),
      key: 'code',
      header: i18n.instant('tenants.list.columns.code'),
      cell: (tenant) => tenant.code ?? i18n.instant('tenants.detail.emptyCode'),
    },
    { key: 'type', header: i18n.instant('tenants.list.columns.type') },
    // `email`/`phone` are selected by `indexSelected()` since 2026-09-10 (OPEN-13).
    {
      key: 'contact',
      header: i18n.instant('tenants.list.columns.contact'),
      cell: (tenant) => tenant.email ?? tenant.phone ?? i18n.instant('tenants.detail.emptyCode'),
    },
    {
      key: 'is_active',
      header: i18n.instant('tenants.list.columns.active'),
      cell: (tenant) => activeLabels[tenant.is_active],
    },
    { key: 'users_count', header: i18n.instant('tenants.list.columns.usersCount') },
    {
      key: 'created_at',
      header: i18n.instant('tenants.list.columns.createdAt'),
      cell: (tenant) => formatBackendUtcDateTime(tenant.created_at, locale),
    },
    { key: 'actions', header: i18n.instant('tenants.list.actions') },
  ];
}

export function buildTenantFilterDefinitions(
  i18n: I18nService,
  typeLabels: TenantTypeLabels,
): readonly FilterDefinition[] {
  return [
    {
      key: 'type',
      label: i18n.instant('tenants.filters.type'),
      options: TenantTypeEnumValues.map((value) => ({ label: typeLabels[value], value })),
    },
    {
      key: 'isActive',
      label: i18n.instant('tenants.filters.active'),
      options: [
        { label: i18n.instant('tenants.status.active'), value: 1 },
        { label: i18n.instant('tenants.status.inactive'), value: 0 },
      ],
    },
  ];
}
