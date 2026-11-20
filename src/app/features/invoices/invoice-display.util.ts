import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { I18nService } from '@core/i18n/i18n.service';
import { InvoiceSeries } from '@domain/enums/invoice-series';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * The **canonical** status a chip should show: the backend's promoted
 * `document_status` (`Invoice::documentStatus()`) when serialized, falling
 * back to the raw legal `status`. One helper so the list chip and the detail
 * header can never disagree about the same invoice (audit F2).
 */
export function invoiceCanonicalStatus(
  record: Pick<InvoiceStatusCarrier, 'document_status' | 'status'>,
): InvoiceStatus | null | undefined {
  return record.document_status ?? record.status;
}

/** The two status fields every invoice payload (list + show) carries. */
interface InvoiceStatusCarrier {
  status: InvoiceStatus | null;
  document_status?: InvoiceStatus | null;
}

const invoiceDocumentTitles: Readonly<Record<InvoiceStatus, string>> = {
  [InvoiceStatus.DRAFT]: 'invoices.document.draft',
  [InvoiceStatus.ISSUED]: 'invoices.document.unpaid',
  [InvoiceStatus.PAID]: 'invoices.document.paid',
  [InvoiceStatus.PARTIALLY_PAID]: 'invoices.document.partiallyPaid',
  [InvoiceStatus.CANCELLED]: 'invoices.document.cancelled',
  [InvoiceStatus.CREDITED]: 'invoices.document.credited',
  [InvoiceStatus.PARTIALLY_CREDITED]: 'invoices.document.partiallyCredited',
};

export function invoiceDocumentTitleKey(status: InvoiceStatus | null | undefined): string {
  return status
    ? (invoiceDocumentTitles[status] ?? 'invoices.document.invoice')
    : 'invoices.document.invoice';
}

/**
 * Chip label maps built from the **generated** enums. `InvoiceStatus` is
 * int-backed and `InvoiceSeries` string-backed (C3); the backend's
 * `status_label` is the PHP `label()` return value — a translation *key*, not
 * copy — so real en/ar text is owned here (CLAUDE.md "Generated code").
 *
 * Lives at the feature root (not under `pages/`) so other features embedding
 * invoice state — an order detail naming its umbrella invoice — can depend on
 * the Invoices feature's public surface without reaching into page-internal
 * files (mirrors `refunds/refund-display.util.ts`).
 */
export function invoiceStatusLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return withEnumColors(InvoiceStatus, {
    [InvoiceStatus.DRAFT]: i18n.instant('invoices.status.draft'),
    [InvoiceStatus.ISSUED]: i18n.instant('invoices.status.issued'),
    [InvoiceStatus.PAID]: i18n.instant('invoices.status.paid'),
    [InvoiceStatus.PARTIALLY_PAID]: i18n.instant('invoices.status.partiallyPaid'),
    [InvoiceStatus.CANCELLED]: i18n.instant('invoices.status.cancelled'),
    [InvoiceStatus.CREDITED]: i18n.instant('invoices.status.credited'),
    [InvoiceStatus.PARTIALLY_CREDITED]: i18n.instant('invoices.status.partiallyCredited'),
  });
}

export function invoiceSeriesLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return withEnumColors(InvoiceSeries, {
    [InvoiceSeries.STANDARD]: i18n.instant('invoices.series.standard'),
    [InvoiceSeries.CREDIT_NOTE]: i18n.instant('invoices.series.creditNote'),
    [InvoiceSeries.PROFORMA]: i18n.instant('invoices.series.proforma'),
  });
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function invoiceStatusVariant(status: InvoiceStatus | null | undefined): StatusChipVariant {
  switch (status) {
    case InvoiceStatus.DRAFT:
      return 'muted';
    case InvoiceStatus.ISSUED:
      return 'neutral';
    case InvoiceStatus.PARTIALLY_PAID:
      return 'warning';
    case InvoiceStatus.PAID:
      return 'success';
    case InvoiceStatus.CANCELLED:
      return 'danger';
    case InvoiceStatus.CREDITED:
      return 'muted';
    case InvoiceStatus.PARTIALLY_CREDITED:
      return 'muted';
    default:
      return 'neutral';
  }
}
