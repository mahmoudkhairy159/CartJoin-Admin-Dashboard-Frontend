import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { BillingPlanQuery, CommercialApiService } from './commercial-api.service';
import {
  BillingOverview,
  BillingQuote,
  BillingInvoice,
  BillingPage,
  SetupReadiness,
} from './billing.models';
export interface FinanceQueue {
  sessions: { tenant_id: number; invoice_id: number; number: string }[];
  unmatched_observations: {
    id: number;
    provider_transaction_id: string;
    event_type: string;
    amount: string;
    currency_code: string;
  }[];
  refund_reviews: {
    id: number;
    tenant_id: number;
    invoice_id: number;
    amount: string;
    refund_reference: string;
  }[];
}
@Injectable({ providedIn: 'root' })
export class BillingApiService {
  private readonly api = inject(ApiClient);
  private readonly commercial = inject(CommercialApiService);
  private base(tenantId?: number) {
    return `tenants/${tenantId}/subscription`;
  }
  overview(tenantId?: number) {
    return this.api.get<BillingOverview>(this.base(tenantId));
  }
  plans(query: BillingPlanQuery = {}) {
    return this.commercial.plans({ ...query, acquirable: true });
  }
  readiness(tenantId?: number) {
    return this.api.get<SetupReadiness>(`tenants/${tenantId}/onboarding`);
  }
  invoices(tenantId?: number, page = 1, perPage?: number) {
    return this.api.get<BillingPage<BillingInvoice>>(this.base(tenantId) + '/invoices', {
      params: offsetPageParams(page, perPage),
    });
  }
  enroll(planId: number, tenantId?: number) {
    return this.api.post(this.base(tenantId) + '/enroll', { plan_id: planId });
  }
  quote(planId: number, tenantId?: number) {
    return this.api.post<BillingQuote>(this.base(tenantId) + '/quotes', { plan_id: planId });
  }
  confirm(quoteId: string, key: string, tenantId?: number) {
    return this.api.post<{ invoice_id: number | null }>(this.base(tenantId) + '/changes', {
      quote_id: quoteId,
      idempotency_key: key,
    });
  }
  testPayment(invoiceId: number, succeeded: boolean, eventId: string, tenantId?: number) {
    return this.api.post(this.base(tenantId) + `/invoices/${invoiceId}/test-payment`, {
      succeeded,
      event_id: eventId,
    });
  }
  cancelChange(tenantId?: number) {
    return this.api.delete(this.base(tenantId) + '/changes/scheduled');
  }
  cancel(cancel: boolean, tenantId?: number) {
    return this.api.put(this.base(tenantId) + '/cancellation', { cancel_at_period_end: cancel });
  }
  reconcile(invoiceId: number, tenantId: number) {
    return this.api.post(this.base(tenantId) + `/invoices/${invoiceId}/reconcile`, {});
  }
  reconcilePayment(invoiceId: number, tenantId: number) {
    return this.api.post<BillingInvoice>(
      this.base(tenantId) + `/invoices/${invoiceId}/reconcile-payment`,
    );
  }
  financeQueue() {
    return this.api.get<FinanceQueue>('subscription-finance');
  }
  submitRefund(
    tenantId: number,
    invoiceId: number,
    payload: {
      capture_reference: string;
      refund_reference: string;
      amount: string;
      reason: string;
    },
  ) {
    return this.api.post(
      `subscription-finance/${tenantId}/invoices/${invoiceId}/refund-reviews`,
      payload,
    );
  }
  approveRefund(tenantId: number, reviewId: number) {
    return this.api.post(`subscription-finance/${tenantId}/refund-reviews/${reviewId}/approve`, {});
  }
  voidInvoice(invoiceId: number, reason: string, tenantId: number) {
    return this.api.post(this.base(tenantId) + `/invoices/${invoiceId}/void`, { reason });
  }
}
