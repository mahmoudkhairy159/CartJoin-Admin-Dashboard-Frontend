import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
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
  created_at: string;
}
export interface PlanDraft {
  slug: string;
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
  marketplace: boolean;
  isTest: boolean;
  featureKeys?: string[];
}
@Injectable({ providedIn: 'root' })
export class CommercialApiService {
  private readonly api = inject(ApiClient);
  plans() {
    return this.api.get<BillingPlan[]>('subscription-plans');
  }
  features() {
    return this.api.get<PackageFeature[]>('subscription-plans/features');
  }
  createPlan(d: PlanDraft) {
    return this.api.post<BillingPlan>('subscription-plans', {
      slug: d.slug,
      version: d.version,
      billing_cycle: d.cycle,
      currency_code: d.currency.toUpperCase(),
      price: d.price,
      trial_days: d.trial,
      grace_days: d.grace,
      max_products: d.maxProducts,
      max_vendors: d.marketplace ? d.maxVendors : 0,
      max_staff: d.maxStaff,
      marketplace_enabled: d.marketplace,
      is_test: d.isTest ? 1 : 0,
      is_published: 1,
      is_active: 1,
      ...(d.featureKeys !== undefined && { feature_keys: d.featureKeys }),
      en: { name: d.nameEn, description: d.descriptionEn },
      ar: { name: d.nameAr, description: d.descriptionAr },
    });
  }
  retire(id: number) {
    return this.api.post(`subscription-plans/${id}/retire`, {});
  }
  applications(page = 1) {
    return this.api.get<BillingPage<MerchantApplication>>('merchant-applications', {
      params: { page },
    });
  }
  approve(id: number, planId: number, notes: string) {
    return this.api.post<MerchantApplication>(`merchant-applications/${id}/approve`, {
      plan_id: planId,
      review_notes: notes,
    });
  }
  reject(id: number, notes: string) {
    return this.api.post<MerchantApplication>(`merchant-applications/${id}/reject`, {
      review_notes: notes,
    });
  }
}
