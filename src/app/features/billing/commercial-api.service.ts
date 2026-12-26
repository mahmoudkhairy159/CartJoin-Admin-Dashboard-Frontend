import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { toQueryParams } from '@core/api/query-params.util';
import { offsetPageParams } from '@cartjoin/dashboard-core/pagination';
import { BillingPage, BillingPlan, PackageFeature } from './billing.models';
export interface MerchantApplication {
  id: number;
  reference: string;
  business_name: string;
  owner_name: string;
  phone: string;
  email: string | null;
  requested_mode: number;
  plan_id: number | null;
  requested_offer?: { plan_id: number | null } | null;
  status: number;
  status_label: string;
  tenant_id: number | null;
  review_notes: string | null;
  reviewer_id: number | null;
  revision: number;
  created_at: string;
}
export interface ApplicationDocument {
  reference: string;
  type: string;
  uploaded_at: string | null;
  verified_at: string | null;
}
export interface PlanDraft {
  slug: string;
  family?: string;
  version: number;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  price: string;
  currency: string;
  cycle: number;
  trial: number;
  grace: number;
  maxProducts: number | null;
  maxVendors: number | null;
  maxStaff: number | null;
  maxBranches?: number | null;
  maxOrders?: number | null;
  marketplace: boolean;
  isTest: boolean;
  featureKeys?: string[];
}
export interface BillingPlanQuery {
  page?: number;
  per_page?: number;
  search?: string;
  id?: number;
  slug?: string;
  acquirable?: boolean;
  marketplace_enabled?: boolean;
  is_active?: boolean;
  is_published?: boolean;
  is_test?: boolean;
}
function planParams(query: BillingPlanQuery) {
  return toQueryParams({ ...query, ...offsetPageParams(query.page, query.per_page) });
}

@Injectable({ providedIn: 'root' })
export class CommercialApiService {
  private readonly api = inject(ApiClient);
  plans(query: BillingPlanQuery = {}) {
    return this.api.get<BillingPage<BillingPlan>>('subscription-plans', {
      params: planParams(query),
    });
  }
  applicationOffers(query: BillingPlanQuery) {
    return this.api.get<BillingPage<BillingPlan>>('merchant-applications/offers', {
      params: planParams(query),
    });
  }
  features() {
    return this.api.get<PackageFeature[]>('subscription-plans/features');
  }
  createPlan(d: PlanDraft, publish = true) {
    return this.api.post<BillingPlan>('subscription-plans', this.planPayload(d, publish));
  }
  editDraft(id: number, revision: number, draft: PlanDraft) {
    return this.api.put<BillingPlan>(`subscription-plans/${id}`, {
      ...this.planPayload(draft, false),
      draft_revision: revision,
    });
  }
  publishDraft(id: number, revision: number) {
    return this.api.post<BillingPlan>(`subscription-plans/${id}/publish`, {
      draft_revision: revision,
    });
  }
  private planPayload(d: PlanDraft, publish: boolean) {
    return {
      slug: d.slug,
      ...(d.family !== undefined && { family_key: d.family.trim() || null }),
      version: d.version,
      billing_cycle: d.cycle,
      currency_code: d.currency.toUpperCase(),
      price: d.price,
      trial_days: d.trial,
      grace_days: d.grace,
      max_products: d.maxProducts,
      max_vendors: d.marketplace ? d.maxVendors : 0,
      max_staff: d.maxStaff,
      ...(d.maxBranches !== undefined && { max_branches: d.maxBranches }),
      ...(d.maxOrders !== undefined && { max_orders: d.maxOrders }),
      marketplace_enabled: d.marketplace,
      is_test: d.isTest ? 1 : 0,
      is_published: publish ? 1 : 0,
      is_active: 1,
      ...(d.featureKeys !== undefined && { feature_keys: d.featureKeys }),
      en: { name: d.nameEn, description: d.descriptionEn },
      ar: { name: d.nameAr, description: d.descriptionAr },
    };
  }
  retire(id: number) {
    return this.api.post(`subscription-plans/${id}/retire`, {});
  }
  applications(page = 1, perPage?: number) {
    return this.api.get<BillingPage<MerchantApplication>>('merchant-applications', {
      params: offsetPageParams(page, perPage),
    });
  }
  approve(id: number, planId: number, notes: string, revision: number, duplicateOverride?: string) {
    return this.api.post<MerchantApplication>(`merchant-applications/${id}/approve`, {
      plan_id: planId,
      review_notes: notes,
      revision,
      ...(duplicateOverride && { duplicate_override: duplicateOverride }),
    });
  }
  reviewHistory(id: number) {
    return this.api.get<
      {
        revision: number;
        status: number;
        actor_id: number | null;
        notes: string | null;
        created_at: string;
      }[]
    >(`merchant-applications/${id}/reviews`);
  }
  createCapacityPack(pack: {
    slug: string;
    version: number;
    resource: string;
    units: number;
    billing_cycle: number;
    currency_code: string;
    price: string;
    is_published: boolean;
  }) {
    return this.api.post('subscription-capacity-packs', pack);
  }
  claim(id: number, revision: number) {
    return this.api.post<MerchantApplication>(`merchant-applications/${id}/claim`, { revision });
  }
  documents(id: number) {
    return this.api.get<ApplicationDocument[]>(`merchant-applications/${id}/documents`);
  }
  requestDocument(id: number, type: string) {
    return this.api.post<ApplicationDocument[]>(`merchant-applications/${id}/documents`, { type });
  }
  verifyDocument(id: number, reference: string) {
    return this.api.post<ApplicationDocument[]>(
      `merchant-applications/${id}/documents/${reference}/verify`,
      {},
    );
  }
  downloadDocument(id: number, reference: string) {
    return this.api.getBlob(`merchant-applications/${id}/documents/${reference}`);
  }
  linkDuplicate(id: number, revision: number, notes: string) {
    return this.api.post<MerchantApplication>(`merchant-applications/${id}/link-duplicate`, {
      revision,
      review_notes: notes,
    });
  }
  requestChanges(id: number, revision: number, notes: string) {
    return this.api.post<MerchantApplication>(`merchant-applications/${id}/request-changes`, {
      revision,
      review_notes: notes,
    });
  }
  reject(id: number, notes: string, revision: number) {
    return this.api.post<MerchantApplication>(`merchant-applications/${id}/reject`, {
      review_notes: notes,
      revision,
    });
  }
}
