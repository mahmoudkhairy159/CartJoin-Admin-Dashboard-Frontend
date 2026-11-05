/**
 * `Modules/ShippingProvider/App/resources/Admin/ShippingProvider/ShippingProviderResource.php`
 * — a global carrier-integration registry, not a tenant-owned resource: no
 * `tenant_id`, no translations, no money.
 *
 * `status`, `supports_labels`, `supports_tracking` are plain `0|1` tinyints.
 * `Modules/ShippingProvider` ships **no `App/Enums` directory** — there is
 * nothing for `scripts/generate-backend-types.mjs` to read for this module, so
 * these unions are legitimately hand-written rather than a rule-7 violation
 * (CLAUDE.md hard rule 7 forbids hand-writing a value that codegen *could*
 * produce; none exists here).
 */
/**
 * A tenant's activation of this provider — one `tenant_shipping_providers`
 * row, projected by the detail resource.
 *
 * `credentials` is **never** on the wire: the column is encrypted and
 * write-only on the model, and the resource exposes only the derived
 * `has_credentials` boolean. Do not add a `credentials` field here.
 */
export interface ShippingProviderTenantBinding {
  id: number;
  tenant_id: number;
  tenant: { id: number; code: string | null; name: string | null } | null;
  is_active: 0 | 1;
  has_credentials: boolean;
  vendor_label_purchase_enabled: 0 | 1;
  created_at: string;
  updated_at: string;
}

/**
 * A `shipment_labels` row. `label_path`/`label_url` are deliberately absent —
 * the label document is tenant-owned and lives on the tenant surface.
 */
export interface ShippingProviderRecentLabel {
  id: number;
  tenant_id: number;
  tenant_name: string | null;
  shipment_id: number;
  /** Display-only — the controller nested-loads shipment.order (bounded to the 10-row roster). */
  order_number?: string | null;
  tracking_number: string | null;
  created_at: string;
}

/**
 * A `provider_rate_quotes` row. `metadata` (free-form carrier JSON that can
 * carry carrier account identifiers) is deliberately absent.
 *
 * `amount` is `DECIMAL(10,2)` and stays a **string** end-to-end — never
 * `parseFloat`ed (CLAUDE.md hard rule 6).
 */
export interface ShippingProviderRecentRateQuote {
  id: number;
  tenant_id: number;
  tenant_name: string | null;
  shipment_id: number | null;
  /** Display-only — the controller nested-loads shipment.order (bounded to the 10-row roster). */
  order_number?: string | null;
  amount: string | null;
  currency_code: string | null;
  expires_at: string | null;
  is_expired: boolean;
  created_at: string;
}

/**
 * Which container binding `carrier.{code}` resolves to. `bound: false` means
 * the provider falls through to `default`.
 */
interface ShippingProviderDriver {
  binding: string;
  bound: boolean;
  default: string;
}

export interface ShippingProvider {
  id: number;
  code: string;
  name: string;
  status: 0 | 1;
  supports_labels: 0 | 1;
  supports_tracking: 0 | 1;
  created_at: string;
  updated_at: string;

  /**
   * Everything below is **detail-only**. `GET /shipping-providers` keeps the
   * original 8-key shape (the resource gates these behind `whenLoaded` /
   * `whenCounted`), so every field here is optional and list code must not
   * assume it.
   */
  tenant_bindings_count?: number;
  active_tenant_bindings_count?: number;
  credentialed_tenant_bindings_count?: number;
  vendor_label_purchase_tenants_count?: number;
  labels_count?: number;
  rate_quotes_count?: number;
  active_rate_quotes_count?: number;

  last_label_at?: string | null;
  last_rate_quote_at?: string | null;
  last_used_at?: string | null;

  /**
   * Shipments reached through `shipment_labels` only — `shipments` has no
   * `provider_id`, so this counts *labelled* shipments, not every shipment
   * that happened to move with this carrier.
   */
  shipments_count?: number;
  /** Zero-filled, keyed by the `ShipmentStatus` int rendered as a string. */
  shipment_status_breakdown?: Record<string, number>;

  /** Public, unauthenticated, POST-only carrier ingest address — not a secret. */
  webhook_url?: string;
  driver?: ShippingProviderDriver;

  tenant_bindings?: readonly ShippingProviderTenantBinding[];
  /** Hard-capped at 10, newest first, never paginated. */
  recent_labels?: readonly ShippingProviderRecentLabel[];
  /** Hard-capped at 10, newest first, never paginated. */
  recent_rate_quotes?: readonly ShippingProviderRecentRateQuote[];
}

/**
 * `StoreShippingProviderRequest`/`UpdateShippingProviderRequest`: `code`/`name`
 * required on create, `sometimes` on update; everything else `sometimes`. The
 * feature always submits the full shape on both create and edit, so a single
 * payload type covers both requests.
 */
export interface ShippingProviderPayload {
  code: string;
  name: string;
  status: 0 | 1;
  supports_labels: 0 | 1;
  supports_tracking: 0 | 1;
}
