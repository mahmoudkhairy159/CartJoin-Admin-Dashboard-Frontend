import { Paginated } from '@core/models/paginated.model';

export type FeatureAudience = 'tenant' | 'vendor' | 'customer';

export const FEATURE_AUDIENCES: readonly FeatureAudience[] = ['tenant', 'vendor', 'customer'];

export interface PackageFeature {
  key: string;
  audience: FeatureAudience;
  label: string;
  description: string;
}

export interface PackageFeatureDecision {
  key: string;
  audience: FeatureAudience;
  granted: boolean;
  available: boolean;
  reason: string;
}

export interface PackageFeatureAccess {
  mode: 'observe' | 'enforce';
  source: 'legacy' | 'plan';
  features: PackageFeatureDecision[];
}

export interface BillingPlan {
  id: number;
  slug: string;
  version: number;
  name: string;
  description: string | null;
  price: string;
  currency_code: string;
  billing_cycle: number;
  trial_days: number;
  grace_days: number;
  max_products: number | null;
  max_vendors: number | null;
  max_staff: number | null;
  max_branches?: number | null;
  max_orders?: number | null;
  marketplace_enabled: boolean;
  is_test: boolean;
  is_active: boolean;
  draft_revision?: number;
  retired_at?: string | null;
  is_published: boolean;
  is_acquirable?: boolean;
  package_key?: 'store' | 'marketplace' | null;
  feature_keys?: string[];
  feature_details?: PackageFeature[];
  translations: Record<string, { name: string; description?: string }>;
}
export interface BillingSubscription {
  id: number;
  tenant_id: number;
  plan: BillingPlan;
  status: number;
  status_label: string;
  pending_plan_id: number | null;
  pending_plan: BillingPlan | null;
  period_starts_at: string;
  period_ends_at: string;
  trial_ends_at: string | null;
  grace_ends_at: string | null;
  cancel_at_period_end: boolean;
  exception_code: string | null;
  exception_invoice_id: number | null;
}
export interface BillingOverview {
  subscription: BillingSubscription | null;
  usage: Record<string, number>;
  legacy_access: boolean;
  new_sales_allowed: boolean;
  mode: number;
  downgrade_blockers: Record<string, number>;
  test_payments_available: boolean;
  feature_access?: PackageFeatureAccess;
  service_access?: {
    state:
      | 'legacy'
      | 'trialing'
      | 'activation_required'
      | 'trial_expired'
      | 'active'
      | 'grace'
      | 'sales_restricted'
      | 'cancelled'
      | 'tenant_inactive';
    access_ends_at: string | null;
    grace_ends_at: string | null;
    new_sales_allowed: boolean;
  };
}
export interface BillingQuote {
  quote_id: string;
  expires_at: string;
  kind: 'activation' | 'upgrade' | 'scheduled';
  plan_id: number;
  period_starts_on_settlement?: boolean;
  period_start: string;
  period_end: string;
  subtotal: string;
  tax_total: string;
  total: string;
  currency_code: string;
  gained_feature_keys?: string[];
  removed_feature_keys?: string[];
}
export interface BillingInvoice {
  live_payment_available?: boolean;
  can_reconcile_provider_payment?: boolean;
  id: number;
  number: string;
  status: number;
  status_label: string;
  total: string;
  currency_code: string;
  is_test: boolean;
  paid_at: string | null;
  period_starts_at: string;
  period_ends_at: string;
  failure_code: string | null;
}
export interface SetupReadiness {
  tenant_id: number;
  steps: Record<string, boolean>;
  ready: boolean;
  provider_mode: string;
}
export type BillingPage<T> = Paginated<T>;

export function billingPlanOptions(
  page: BillingPage<BillingPlan> | undefined,
  label: (plan: BillingPlan) => string,
) {
  if (!page) return undefined;
  return { ...page, items: page.items.map((plan) => ({ id: plan.id, name: label(plan), plan })) };
}
