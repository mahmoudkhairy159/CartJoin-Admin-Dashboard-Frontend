import { I18nService } from '@core/i18n/i18n.service';
import { VendorPayoutAccountListItem } from '@domain/models/vendor-payout-account.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';

export function vendorPayoutAccountVerifiedLabels(
  i18n: I18nService,
): Readonly<Record<string, string>> {
  return {
    true: i18n.instant('vendorPayoutAccounts.status.verified'),
    false: i18n.instant('vendorPayoutAccounts.status.unverified'),
  };
}

export function vendorPayoutAccountColumns(
  i18n: I18nService,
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
