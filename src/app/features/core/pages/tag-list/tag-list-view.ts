import { I18nService } from '@core/i18n/i18n.service';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { Tag } from '../../models/tag.models';

export function tagStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    1: i18n.instant('tags.status.active'),
    0: i18n.instant('tags.status.inactive'),
  };
}

export function tagColumns(i18n: I18nService, locale: string): readonly DataTableColumn<Tag>[] {
  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'tag' as const, id: row.id }),
      key: 'name',
      header: i18n.instant('tags.columns.name'),
    },
    { key: 'is_active', header: i18n.instant('tags.columns.status') },
    {
      key: 'created_at',
      header: i18n.instant('tags.columns.createdAt'),
      cell: (tag) => formatBackendUtcDateTime(tag.created_at, locale),
    },
    { key: 'actions', header: i18n.instant('tags.columns.actions') },
  ];
}

export function tagFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      key: 'isActive',
      label: i18n.instant('tags.filters.status'),
      options: [
        { label: i18n.instant('tags.status.active'), value: 1 },
        { label: i18n.instant('tags.status.inactive'), value: 0 },
      ],
    },
  ];
}

export function tagSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('tags.sort.field'),
    directionLabel: i18n.instant('tags.sort.direction'),
    noneLabel: i18n.instant('tags.sort.none'),
    ascendingLabel: i18n.instant('tags.sort.ascending'),
    descendingLabel: i18n.instant('tags.sort.descending'),
    options: [
      { label: i18n.instant('tags.sort.options.id'), value: 'id' },
      { label: i18n.instant('tags.sort.options.createdAt'), value: 'created_at' },
      { label: i18n.instant('tags.sort.options.updatedAt'), value: 'updated_at' },
    ],
  };
}
