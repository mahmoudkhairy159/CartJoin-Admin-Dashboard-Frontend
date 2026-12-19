export const duplicateCustomerInventoryFields = [
  'addresses',
  'purchases',
  'store_relationships',
  'consents',
  'group_memberships',
  'reviews',
  'wallet_balances',
  'wallet_holds',
  'loyalty_balances',
  'open_orders',
  'open_refunds',
  'open_returns',
  'open_support_cases',
  'open_payments',
] as const;

type CustomerAccountInventory = { customer_id: number } & Record<
  (typeof duplicateCustomerInventoryFields)[number],
  number
>;

export interface DuplicateCustomerCase {
  id: number;
  accounts: CustomerAccountInventory[];
  overlapping_reviews: number;
  financial_review_required: boolean;
  surviving_customer_id: number | null;
  proof_complete: boolean;
  resolved_at: string | null;
}

export interface CustomerClosure {
  id: number;
  closed_at: string;
  erased_at: string | null;
  retention_review: Record<string, number>;
}
