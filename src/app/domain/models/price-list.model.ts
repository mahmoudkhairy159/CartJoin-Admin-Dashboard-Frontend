export type PriceListEffectiveState =
  | 'review_required'
  | 'disabled'
  | 'scheduled'
  | 'live'
  | 'expired';

export interface PriceListItem {
  id: number;
  price_list_id: number;
  variant_id: number;
  product_id?: number | null;
  variant_name?: string | null;
  variant_sku?: string | null;
  price: string | null;
  min_quantity: number;
}

export interface PriceList {
  id: number;
  tenant_id: number;
  tenant_name?: string | null;
  tenant?: { id: number; name: string };
  user_group_id: number | null;
  user_group_name?: string | null;
  priority?: number;
  name: string;
  currency_id: number;
  currency_code?: string;
  is_active: boolean;
  effective_state?: PriceListEffectiveState;
  valid_from: string | null;
  valid_to: string | null;
  created_at: string | null;
  updated_at: string | null;
  items_count?: number;
  /** Complete embedded relation on the compatibility show response. */
  items?: readonly PriceListItem[];
}
