import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
  FilterOption,
} from '@shared/components/filter-bar/filter-bar.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { FaqListItem } from '@domain/models/faq.model';

export function faqStatusLabels(i18n: I18nService): Record<0 | 1, string> {
  return {
    0: i18n.instant('status.inactive'),
    1: i18n.instant('status.active'),
  };
}

export function faqListColumns(
  i18n: I18nService,
  locale: string,
  options: { includeTenant: boolean; includeCategory: boolean },
): readonly DataTableColumn<FaqListItem>[] {
  const columns: DataTableColumn<FaqListItem>[] = [
    {
      key: 'id',
      header: i18n.instant('table.columns.id'),
      align: 'end',
    },
    {
      reference: (row) => ({ type: 'faq' as const, id: row.id }),
      key: 'question',
      header: i18n.instant('faqs.columns.question'),
      cell: (row) => row.question,
    },
  ];

  if (options.includeCategory) {
    columns.push({
      reference: (row) => ({ type: 'faq-category' as const, id: row.faq_category_id }),
      key: 'faq_category',
      header: i18n.instant('faqs.columns.category'),
      cell: (row) => row.faq_category?.name ?? i18n.instant('faqs.emptyValue'),
    });
  }

  if (options.includeTenant) {
    columns.push({
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('faqs.columns.tenant'),
      cell: (row) => row.tenant_name || `#${row.tenant_id}`,
    });
  }

  columns.push(
    {
      key: 'sort_order',
      header: i18n.instant('faqs.columns.order'),
      align: 'end',
      cell: (row) => row.sort_order ?? i18n.instant('faqs.emptyValue'),
    },
    {
      key: 'is_active',
      header: i18n.instant('faqs.columns.status'),
    },
    {
      key: 'updated_at',
      header: i18n.instant('faqs.columns.updatedAt'),
      cell: (row) =>
        formatBackendUtcDateTime(row.updated_at, locale, 'medium', i18n.instant('faqs.emptyValue')),
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  );

  return columns;
}

export function faqListFilters(
  i18n: I18nService,
  tenantSource: EntitySelectSource,
  categorySource: EntitySelectSource,
  options: { includeTenant: boolean; includeCategory: boolean },
): readonly FilterDefinition[] {
  const filters: FilterDefinition[] = [];

  if (options.includeTenant) {
    filters.push({
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('faqs.filters.tenant'),
      source: tenantSource,
    });
  }

  if (options.includeCategory) {
    filters.push({
      kind: 'entity',
      key: 'faqCategoryId',
      label: i18n.instant('faqs.filters.category'),
      source: categorySource,
    });
  }

  filters.push({
    key: 'isActive',
    label: i18n.instant('faqs.filters.status'),
    options: statusOptions(i18n),
  });

  return filters;
}

export function faqSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('faqs.columns.order'), value: 'sort_order' },
      { label: i18n.instant('faqs.columns.question'), value: 'question' },
      { label: i18n.instant('faqs.columns.status'), value: 'is_active' },
      { label: i18n.instant('faqs.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('faqs.columns.updatedAt'), value: 'updated_at' },
    ],
  };
}

function statusOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('status.active'), value: 1 },
    { label: i18n.instant('status.inactive'), value: 0 },
  ];
}
