import { I18nService } from '@core/i18n/i18n.service';
import { VendorDocumentStatus } from '@domain/enums/vendor-document-status';
import { VendorDocumentType } from '@domain/enums/vendor-document-type';
import { VendorDocument } from '@domain/models/vendor-document.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';

export function vendorDocumentTypeLabels(i18n: I18nService): Readonly<Record<number, string>> {
  return {
    [VendorDocumentType.TRADE_LICENSE]: i18n.instant('vendorDocuments.types.tradeLicense'),
    [VendorDocumentType.TAX_CERTIFICATE]: i18n.instant('vendorDocuments.types.taxCertificate'),
    [VendorDocumentType.BANK_STATEMENT]: i18n.instant('vendorDocuments.types.bankStatement'),
    [VendorDocumentType.IDENTITY_DOCUMENT]: i18n.instant('vendorDocuments.types.identityDocument'),
    [VendorDocumentType.OTHER]: i18n.instant('vendorDocuments.types.other'),
  };
}

export function vendorDocumentStatusLabels(i18n: I18nService): Readonly<Record<number, string>> {
  return {
    [VendorDocumentStatus.PENDING]: i18n.instant('vendorDocuments.status.pending'),
    [VendorDocumentStatus.APPROVED]: i18n.instant('vendorDocuments.status.approved'),
    [VendorDocumentStatus.REJECTED]: i18n.instant('vendorDocuments.status.rejected'),
  };
}

export function vendorDocumentColumns(
  i18n: I18nService,
): readonly DataTableColumn<VendorDocument>[] {
  return [
    { key: 'id', header: i18n.instant('vendorDocuments.list.columns.id'), align: 'end' },
    { key: 'type', header: i18n.instant('vendorDocuments.list.columns.type') },
    { key: 'status', header: i18n.instant('vendorDocuments.list.columns.status') },
    { key: 'preview', header: i18n.instant('vendorDocuments.list.columns.preview') },
    { key: 'created_at', header: i18n.instant('vendorDocuments.list.columns.createdAt') },
    { key: 'actions', header: i18n.instant('vendorDocuments.list.actions') },
  ];
}
