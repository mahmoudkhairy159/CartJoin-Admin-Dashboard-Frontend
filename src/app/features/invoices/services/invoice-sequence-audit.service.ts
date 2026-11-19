import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import {
  InvoiceSequenceDocument,
  InvoiceSequenceDocumentType,
  InvoiceSequenceExceptionPage,
} from './invoice-sequence.models';

interface InvoiceSequenceFindingsQuery {
  tenantId?: number;
  series?: string;
  period?: string;
  page: number;
  perPage: number;
}

@Injectable({ providedIn: 'root' })
export class InvoiceSequenceAuditService {
  private readonly api = inject(ApiClient);

  findings(query: InvoiceSequenceFindingsQuery) {
    return this.api.get<InvoiceSequenceExceptionPage>('invoice-sequences/exceptions', {
      params: toQueryParams({
        tenant_id: query.tenantId,
        series: query.series,
        period: query.period,
        page: query.page,
        per_page: query.perPage,
      }),
    });
  }

  document(type: InvoiceSequenceDocumentType, id: number, tenantId: number) {
    return this.api.get<InvoiceSequenceDocument>(`invoice-sequences/documents/${type}/${id}`, {
      params: toQueryParams({ tenant_id: tenantId }),
    });
  }
}
