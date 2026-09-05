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
export interface ShippingProvider {
  id: number;
  code: string;
  name: string;
  status: 0 | 1;
  supports_labels: 0 | 1;
  supports_tracking: 0 | 1;
  created_at: string;
  updated_at: string;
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
