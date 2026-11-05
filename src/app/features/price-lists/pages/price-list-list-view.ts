import { I18nService } from '@core/i18n/i18n.service';
import { PriceList } from '@domain/models/price-list.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import {
  FilterBarSortDefinition,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { priceListCurrencyLabel, priceListTenantName } from '../price-list-display.util';

export {
  booleanChipValue,
  priceListActiveLabels,
  priceListActiveVariant,
  priceListCurrencyLabel,
  priceListTenantName,
} from '../price-list-display.util';

/**
 * PL-OPEN-1: `PriceListResource` emits `tenant_id` but **no tenant object**
 * (the controller eager-loads the relation; the resource drops it), so the
 * owning-tenant column reads from the session-cached `TenantLookup` — the
 * Payments treatment, not the User Groups one.
 *
 * The user-group cell is plain text: `user_group_id` is a bare FK on this
 * resource (no embedded group, no name), and there is no `user-group` entry in
 * `ENTITY_DESTINATIONS` yet, so an anchor would be a guess. The list is still
 * reachable the other way round — a user-group detail page scopes this very
 * component by `userGroupId`.
 */
export function priceListColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<PriceList>[] {
  const dash = i18n.instant('priceLists.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'name',
      header: i18n.instant('priceLists.columns.name'),
      cell: (row) => row.name,
    },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('priceLists.columns.tenant'),
      cell: (row) => priceListTenantName(row, tenantLookup.nameFor(row.tenant_id)),
    },
    {
      // The admin list now eager-loads the user group, so the payload name
      // leads and the muted `#id` covers pre-refresh payloads; a group-less
      // price list keeps the dash. Links to the user group like the detail.
      reference: (row) => ({ type: 'user-group' as const, id: row.user_group_id }),
      key: 'user_group_id',
      header: i18n.instant('priceLists.columns.userGroup'),
      referenceName: (row) => (row.user_group_id === null ? dash : (row.user_group_name ?? null)),
    },
    {
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      key: 'currency',
      header: i18n.instant('priceLists.columns.currency'),
      cell: (row) => priceListCurrencyLabel(row) || dash,
    },
    {
      key: 'is_active',
      header: i18n.instant('priceLists.columns.status'),
    },
    {
      key: 'items_count',
      header: i18n.instant('priceLists.columns.itemsCount'),
      align: 'end',
      // `whenCounted('items')` — list rows only; the show payload carries the
      // items themselves instead (`showWithCount()` is not overridden).
      cell: (row) => row.items_count ?? dash,
    },
    {
      key: 'valid_from',
      header: i18n.instant('priceLists.columns.validFrom'),
      cell: (row) =>
        row.valid_from ? formatBackendUtcDateTime(row.valid_from, locale, 'medium', dash) : dash,
    },
    {
      key: 'valid_to',
      header: i18n.instant('priceLists.columns.validTo'),
      cell: (row) =>
        row.valid_to ? formatBackendUtcDateTime(row.valid_to, locale, 'medium', dash) : dash,
    },
    {
      key: 'created_at',
      header: i18n.instant('priceLists.columns.createdAt'),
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

export interface PriceListFilterSources {
  tenant: EntitySelectSource;
  currency: EntitySelectSource;
  /**
   * Omitted when the signed-in admin lacks `user_groups.show`: the picker is
   * backed by `GET /user-groups`, so without that permission the request would
   * 403 and the control would be a dead input. The `userGroupId` key stays
   * usable as a relationship scope either way.
   */
  userGroup?: EntitySelectSource;
}

/**
 * The five controls `Admin\PriceListController::indexFilters()` whitelists
 * besides `search` (which the filter bar always renders).
 *
 * `userGroupId` deserves a note. This surface publishes **no `list-dropdown`
 * endpoint at all**, so the usual picker source does not exist. Rather than
 * drop the control the way Payments drops `orderId`/`invoiceId`, it is fed
 * from the real `GET /user-groups` index — same guard, same permission, same
 * server-side `search`, only the row shape narrowed (see
 * `UserGroupsApiService.listOptions`). That is honest: nothing is invented and
 * nothing is filtered client-side. It is hidden when the admin cannot read
 * user groups, and hidden again when a user-group detail page has fixed the
 * key through `RELATED_LIST_SCOPE`.
 */
export function priceListFilters(
  i18n: I18nService,
  sources: PriceListFilterSources,
): readonly FilterDefinition[] {
  const filters: FilterDefinition[] = [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('priceLists.filters.tenant'),
      source: sources.tenant,
    },
  ];

  if (sources.userGroup) {
    filters.push({
      kind: 'entity',
      key: 'userGroupId',
      label: i18n.instant('priceLists.filters.userGroup'),
      source: sources.userGroup,
    });
  }

  filters.push(
    {
      kind: 'entity',
      key: 'currencyId',
      label: i18n.instant('priceLists.filters.currency'),
      source: sources.currency,
    },
    {
      key: 'isActive',
      label: i18n.instant('priceLists.filters.status'),
      options: [
        { label: i18n.instant('status.active'), value: 1 },
        { label: i18n.instant('status.inactive'), value: 0 },
      ],
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('priceLists.filters.dateRange'),
      placeholder: i18n.instant('priceLists.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  );

  return filters;
}

/** Only `BaseController`'s default allowlist — every other column degrades silently. */
export function priceListSortDefinition(i18n: I18nService): FilterBarSortDefinition {
  return {
    fieldLabel: i18n.instant('filters.sort.field'),
    directionLabel: i18n.instant('filters.sort.direction'),
    noneLabel: i18n.instant('filters.sort.none'),
    ascendingLabel: i18n.instant('filters.sort.ascending'),
    descendingLabel: i18n.instant('filters.sort.descending'),
    options: [
      { label: i18n.instant('table.columns.id'), value: 'id' },
      { label: i18n.instant('priceLists.columns.createdAt'), value: 'created_at' },
      { label: i18n.instant('priceLists.columns.updatedAt'), value: 'updated_at' },
    ],
  };
}
