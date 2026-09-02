import { I18nService } from '@core/i18n/i18n.service';
import { FaqCategoryListItem } from '@domain/models/faq.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
  FilterOption,
} from '@shared/components/filter-bar/filter-bar.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';

export function faqCategoryStatusLabels(i18n: I18nService): Record<0 | 1, string> {
  return {
    0: i18n.instant('status.inactive'),
    1: i18n.instant('status.active'),
  };
}

export function faqCategoryColumns(
  i18n: I18nService,
  locale: string,
  options: { includeTenant: boolean },
): readonly DataTableColumn<FaqCategoryListItem>[] {
  const columns: DataTableColumn<FaqCategoryListItem>[] = [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'faq-category' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('faqCategories.columns.name'),
      cell: (row) => row.name,
    },
    {
      key: 'slug',
      header: i18n.instant('faqCategories.columns.slug'),
      cell: (row) => row.slug,
    },
  ];

  if (options.includeTenant) {
    columns.push({
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('faqCategories.columns.tenant'),
      cell: (row) => row.tenant_name || `#${row.tenant_id}`,
    });
  }

  columns.push(
    {
      key: 'faqs_count',
      header: i18n.instant('faqCategories.columns.faqCount'),
      align: 'end',
      cell: (row) => row.faqs_count ?? i18n.instant('faqCategories.emptyValue'),
    },
    {
      key: 'sort_order',
      header: i18n.instant('faqCategories.columns.order'),
      align: 'end',
      cell: (row) => row.sort_order ?? i18n.instant('faqCategories.emptyValue'),
    },
    {
      key: 'is_active',
      header: i18n.instant('faqCategories.columns.status'),
    },
    {
      key: 'updated_at',
      header: i18n.instant('faqCategories.columns.updatedAt'),
      cell: (row) =>
        formatBackendUtcDateTime(
          row.updated_at,
          locale,
          'medium',
          i18n.instant('faqCategories.emptyValue'),
        ),
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  );

  return columns;
}

export function faqCategoryFilters(
  i18n: I18nService,
  tenantSource: EntitySelectSource,
  options: { includeTenant: boolean },
): readonly FilterDefinition[] {
  const filters: FilterDefinition[] = [];

  if (options.includeTenant) {
    filters.push({
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('faqCategories.filters.tenant'),
      source: tenantSource,
    });
  }

  filters.push({
    key: 'isActive',
    label: i18n.instant('faqCategories.filters.status'),
    options: statusOptions(i18n),
  });

  return filters;
}

export function faqCategorySortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('faqCategories.columns.order'), value: 'sort_order' },
      { label: i18n.instant('faqCategories.columns.name'), value: 'name' },
      { label: i18n.instant('faqCategories.columns.faqCount'), value: 'faqs_count' },
      { label: i18n.instant('faqCategories.columns.status'), value: 'is_active' },
      { label: i18n.instant('faqCategories.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('faqCategories.columns.updatedAt'), value: 'updated_at' },
    ],
  };
}

function statusOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('status.active'), value: 1 },
    { label: i18n.instant('status.inactive'), value: 0 },
  ];
}
