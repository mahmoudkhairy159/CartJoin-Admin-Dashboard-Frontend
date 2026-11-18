import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import type { DiscoveryStatus } from '@domain/enums/discovery-status';
export interface DiscoveryStoreReview {
  id: number;
  tenant_id: number;
  name: Record<string, string>;
  opted_in: number;
  status: DiscoveryStatus;
  revision: number;
  storefront_url: string;
  review_notes: string | null;
}
export interface DiscoveryOfferReview {
  id: number;
  tenant_id: number;
  product_id: number;
  name: Record<string, string>;
  store: Record<string, string>;
  opted_in: number;
  status: DiscoveryStatus;
  revision: number;
  source_hash: string | null;
  review_notes: string | null;
  synced_at: string | null;
  sync_error: string | null;
}
export interface DiscoveryReviewQueue {
  stores: DiscoveryStoreReview[];
  offers: DiscoveryOfferReview[];
  pagination: { current_page: number; last_page: number };
}
export interface DiscoveryReviewInput {
  approved: boolean;
  revision: number;
  notes: string;
  source_hash?: string;
}
@Injectable({ providedIn: 'root' })
export class DiscoveryApiService extends CrudApiService<DiscoveryOfferReview> {
  constructor() {
    super(inject(ApiClient), 'discovery');
  }
  queue(page = 1) {
    return this.api.get<DiscoveryReviewQueue>('discovery', { params: { page } });
  }
  reviewStore(tenant: number, input: DiscoveryReviewInput) {
    return this.api.put(`discovery/stores/${tenant}`, input);
  }
  reviewOffer(tenant: number, product: number, input: DiscoveryReviewInput) {
    return this.api.put(`discovery/stores/${tenant}/offers/${product}`, input);
  }
}
