import { I18nService } from '@core/i18n/i18n.service';
import { VendorPayoutAccountListItem } from '@domain/models/vendor-payout-account.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { TenantLookup } from '@shared/utils/tenant-lookup';

export function vendorPayoutAccountVerifiedLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  // Keyed `1`/`0`, not `'true'`/`'false'`: the chip derives its tone from the
  // value (`1` -> success, `0` -> danger) and the string forms match neither,
  // so both states used to render identically neutral.
  return {
    1: i18n.instant('vendorPayoutAccounts.status.verified'),
    0: i18n.instant('vendorPayoutAccounts.status.unverified'),
  };
}

export function vendorPayoutAccountColumns(
  i18n: I18nService,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<VendorPayoutAccountListItem>[] {
  return [
    {
      key: 'vendor',
      header: i18n.instant('nav.vendors'),
      reference: (row: VendorPayoutAccountListItem) => ({ type: 'vendor', id: row.vendor_id }),
      cell: (row: VendorPayoutAccountListItem) => '#' + row.vendor_id,
    },
    { key: 'id', header: i18n.instant('vendorPayoutAccounts.list.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_id',
      header: i18n.instant('vendorPayoutAccounts.list.columns.tenant'),
      // List rows carry no `tenant` object, so the session-cached dropdown
      // lookup is the only name source — never a per-row request.
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
      align: 'end',
    },
    { key: 'provider', header: i18n.instant('vendorPayoutAccounts.list.columns.provider') },
    {
      key: 'external_account_reference_masked',
      header: i18n.instant('vendorPayoutAccounts.list.columns.reference'),
    },
    { key: 'is_verified', header: i18n.instant('vendorPayoutAccounts.list.columns.verified') },
    { key: 'created_at', header: i18n.instant('vendorPayoutAccounts.list.columns.createdAt') },
    { key: 'actions', header: i18n.instant('vendorPayoutAccounts.list.actions') },
  ];
}
