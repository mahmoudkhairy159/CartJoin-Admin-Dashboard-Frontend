import { I18nService } from '@core/i18n/i18n.service';
import { InvoiceSeries } from '@domain/enums/invoice-series';
import { InvoiceStatus } from '@domain/enums/invoice-status';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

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
  return {
    [InvoiceStatus.DRAFT]: i18n.instant('invoices.status.draft'),
    [InvoiceStatus.ISSUED]: i18n.instant('invoices.status.issued'),
    [InvoiceStatus.PAID]: i18n.instant('invoices.status.paid'),
    [InvoiceStatus.PARTIALLY_PAID]: i18n.instant('invoices.status.partiallyPaid'),
    [InvoiceStatus.CANCELLED]: i18n.instant('invoices.status.cancelled'),
    [InvoiceStatus.CREDITED]: i18n.instant('invoices.status.credited'),
    [InvoiceStatus.PARTIALLY_CREDITED]: i18n.instant('invoices.status.partiallyCredited'),
  };
}

export function invoiceSeriesLabels(i18n: I18nService): Readonly<Record<string | number, string>> {
  return {
    [InvoiceSeries.STANDARD]: i18n.instant('invoices.series.standard'),
    [InvoiceSeries.CREDIT_NOTE]: i18n.instant('invoices.series.creditNote'),
    [InvoiceSeries.PROFORMA]: i18n.instant('invoices.series.proforma'),
  };
}

/**
 * `status-chip` derives its polarity from `0 | 1`, which never matches a
 * seven-case int enum, so every lifecycle chip would render neutral. This pins
 * one tone per case: draft gray, issued sky (since spec 079 the *normal*
 * post-checkout state, so it must not look like an alarm), partially paid
 * amber, paid green, cancelled rose, credited orange (a full reversal),
 * partially credited violet.
 */
export function invoiceStatusVariant(status: InvoiceStatus | null | undefined): StatusChipVariant {
  switch (status) {
    case InvoiceStatus.DRAFT:
      return 'muted';
    case InvoiceStatus.ISSUED:
      return 'info';
    case InvoiceStatus.PARTIALLY_PAID:
      return 'warning';
    case InvoiceStatus.PAID:
      return 'success';
    case InvoiceStatus.CANCELLED:
      return 'danger';
    case InvoiceStatus.CREDITED:
      return 'caution';
    case InvoiceStatus.PARTIALLY_CREDITED:
      return 'progress';
    default:
      return 'neutral';
  }
}
