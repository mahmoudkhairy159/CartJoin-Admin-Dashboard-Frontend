import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { I18nService } from '@core/i18n/i18n.service';
import { VendorAddressType } from '@domain/enums/vendor-address-type';
import { VendorAddress } from '@domain/models/vendor-address.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { TenantLookup } from '@shared/utils/tenant-lookup';

export function vendorAddressTypeLabels(i18n: I18nService): Readonly<Record<number, string>> {
  return withEnumColors(VendorAddressType, {
    [VendorAddressType.LEGAL]: i18n.instant('vendorAddresses.types.legal'),
    [VendorAddressType.WAREHOUSE]: i18n.instant('vendorAddresses.types.warehouse'),
    [VendorAddressType.OFFICE]: i18n.instant('vendorAddresses.types.office'),
    [VendorAddressType.RETURNS]: i18n.instant('vendorAddresses.types.returns'),
  });
}

export function vendorAddressColumns(
  i18n: I18nService,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<VendorAddress>[] {
  return [
    {
      key: 'vendor',
      header: i18n.instant('nav.vendors'),
      reference: (row: VendorAddress) => ({ type: 'vendor', id: row.vendor_id }),
      cell: (row: VendorAddress) => row.vendor?.name ?? '#' + row.vendor_id,
    },
    { key: 'id', header: i18n.instant('vendorAddresses.list.columns.id'), align: 'end' },
    { key: 'type', header: i18n.instant('vendorAddresses.list.columns.type') },
    { key: 'address', header: i18n.instant('vendorAddresses.list.columns.address') },
    {
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_id',
      header: i18n.instant('vendorAddresses.list.columns.tenant'),
      // A null `tenant_id` is a platform-wide address; otherwise the
      // session-cached dropdown lookup is the only name source — rows carry no
      // `tenant` object.
      cell: (row) =>
        row.tenant_id !== null
          ? (tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`)
          : i18n.instant('vendorAddresses.list.globalAddress'),
      align: 'end',
    },
    { key: 'phone', header: i18n.instant('vendorAddresses.list.columns.phone') },
    { key: 'created_at', header: i18n.instant('vendorAddresses.list.columns.createdAt') },
    { key: 'actions', header: i18n.instant('vendorAddresses.list.actions') },
  ];
}
