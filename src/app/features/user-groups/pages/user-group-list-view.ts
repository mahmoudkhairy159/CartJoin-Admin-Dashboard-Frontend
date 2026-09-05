import { I18nService } from '@core/i18n/i18n.service';
import { UserGroup } from '@domain/models/user-group.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { userGroupTenantName } from '../user-group-display.util';

export {
  booleanChipValue,
  userGroupDefaultLabels,
  userGroupDefaultVariant,
  userGroupTenantName,
} from '../user-group-display.util';

/**
 * `tenant` is embedded (`{id, name}`) on every row, so the owning-tenant column
 * reads straight off the record — the session-cached `TenantLookup` is only a
 * fallback for a `whenLoaded` elision, not the primary source (contrast
 * Payments, where the resource never embeds a tenant at all).
 */
export function userGroupColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<UserGroup>[] {
  const dash = i18n.instant('userGroups.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'name',
      header: i18n.instant('userGroups.columns.name'),
      cell: (row) => row.name,
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('userGroups.columns.tenant'),
      cell: (row) => userGroupTenantName(row, tenantLookup.nameFor(row.tenant_id)),
    },
    {
      key: 'is_default',
      header: i18n.instant('userGroups.columns.isDefault'),
    },
    {
      key: 'member_count',
      header: i18n.instant('userGroups.columns.memberCount'),
      align: 'end',
      // `whenCounted('users')` — present on index and show alike.
      cell: (row) => row.member_count ?? dash,
    },
    {
      key: 'description',
      header: i18n.instant('userGroups.columns.description'),
      cell: (row) => row.description?.trim() || dash,
    },
    {
      key: 'created_at',
      header: i18n.instant('userGroups.columns.createdAt'),
      cell: (row) =>
        row.created_at ? formatBackendUtcDateTime(row.created_at, locale, 'medium', dash) : dash,
    },
    {
      key: 'actions',
      header: i18n.instant('table.columns.actions'),
      align: 'end',
    },
  ];
}

export interface UserGroupFilterSources {
  tenant: EntitySelectSource;
}

/**
 * Exactly the three controls `Admin\UserGroupController::indexFilters()`
 * whitelists besides `search` (which the filter bar always renders):
 * `tenantId`, `isDefault`, `dateRange`. Nothing else exists on
 * `UserGroupFilter`, so nothing else is offered.
 *
 * `isDefault` is a plain `0 | 1` tinyint — no enum exists in this module — so
 * its options come from feature copy, never a generated label map.
 */
export function userGroupFilters(
  i18n: I18nService,
  sources: UserGroupFilterSources,
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('userGroups.filters.tenant'),
      source: sources.tenant,
    },
    {
      key: 'isDefault',
      label: i18n.instant('userGroups.filters.isDefault'),
      options: [
        { label: i18n.instant('userGroups.default.yes'), value: 1 },
        { label: i18n.instant('userGroups.default.no'), value: 0 },
      ],
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('userGroups.filters.dateRange'),
      placeholder: i18n.instant('userGroups.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}

/** Only `BaseController`'s default allowlist — every other column would degrade silently. */
export function userGroupSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('userGroups.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('userGroups.columns.updatedAt'), value: 'updated_at' },
    ],
  };
}
