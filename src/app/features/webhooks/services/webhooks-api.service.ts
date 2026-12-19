import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { toQueryParams } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';
import {
  TenantWebhook,
  WebhookBlockPayload,
  WebhookDelivery,
  WebhookMetrics,
} from '@domain/models/webhook.model';
import { WebhookListQuery } from '../models/webhook-filters.model';
import { WebhookDeliveryListQuery } from '../models/webhook-delivery-filters.model';
import { webhookDeliveryListParams, webhookListParams } from './webhook-query.util';

/** Suppresses the interceptor's global 403 toast for a dialog-rendered write. */
export interface WebhookWriteOptions {
  context?: HttpContext;
}

/**
 * `Modules/Webhook/routes/admin-api.php` — **exactly five routes**, all under
 * the `webhooks` prefix:
 *
 * ```php
 * Route::get ('/',                            'index');       // webhook-deliveries.show
 * Route::get ('/deliveries',                  'deliveries');  // webhook-deliveries.show
 * Route::get ('/{webhook}/deliveries/{delivery}', 'delivery'); // webhook-deliveries.show
 * Route::post('/{webhook}/block',             'block');       // webhooks.block
 * Route::post('/{webhook}/unblock',           'unblock');     // webhooks.unblock
 * ```
 *
 * Consequences this service encodes, all verified against source:
 *
 * - **There is no single-webhook show.** The inherited `show()` would hit
 *   `GET /webhooks/{id}`, which matches nothing (`/{webhook}/deliveries/…` is
 *   three segments) — never call it. Neither `create`, `update`, `destroy`,
 *   `toggleActive`, the export helpers nor `listDropdown` correspond to a real
 *   endpoint either. Only the five methods below do.
 * - **There is no admin replay.** Manual redelivery is a tenant-guard route
 *   (`manual_replay_count` on a delivery row records that the tenant already
 *   did it). Do not add one here.
 * - **A delivery is addressed by two ids.** `delivery(int $webhook, string
 *   $delivery)` scopes by `tenant_webhook_id` *and* `public_id`, so the webhook
 *   id is not decorative — a UUID alone will not resolve.
 * - **A delivery id is a UUID string.** The route constrains only the webhook
 *   segment (`->whereNumber('webhook')`); the delivery segment is free-form and
 *   the repository matches `public_id`. Never numeric-coerce it.
 * - `POST /block` carries `{ reason }` (required, max 500); `POST /unblock`
 *   carries **no body at all**.
 * - Unknown webhook or delivery → **404** with the module's `not-found`
 *   message. 404 renders a not-found state; it never signs anyone out.
 */
@Injectable({ providedIn: 'root' })
export class WebhooksApiService extends CrudApiService<TenantWebhook, number> {
  constructor() {
    const api = inject(ApiClient);

    super(api, 'webhooks');
  }

  /** `GET /webhooks` — registrations across every tenant. */
  listRecords(query: WebhookListQuery = {}): Observable<Paginated<TenantWebhook> | undefined> {
    return this.list(webhookListParams(query));
  }

  eventCatalog(): Observable<
    { events: readonly { name: string; schema_version: number }[] } | undefined
  > {
    return this.api.get('webhooks/events');
  }

  deliveryMetrics(tenantId?: number): Observable<WebhookMetrics | undefined> {
    return this.api.get<WebhookMetrics>('webhooks/delivery-metrics', {
      params: toQueryParams({ tenantId }),
    });
  }

  /** `GET /webhooks/deliveries` — the delivery queue across every tenant. */
  listDeliveries(
    query: WebhookDeliveryListQuery = {},
  ): Observable<Paginated<WebhookDelivery> | undefined> {
    return this.api.get<Paginated<WebhookDelivery>>(`${this.resourcePath}/deliveries`, {
      params: toQueryParams(webhookDeliveryListParams(query)),
    });
  }

  /**
   * `GET /webhooks/{webhook}/deliveries/{delivery}` — one delivery plus its
   * eager-loaded `attempts[]`. Both ids are required; `deliveryId` stays a
   * string because it is the UUID `public_id`.
   */
  showDelivery(webhookId: number, deliveryId: string): Observable<WebhookDelivery | undefined> {
    return this.api.get<WebhookDelivery>(
      `${this.resourcePath}/${webhookId}/deliveries/${encodeURIComponent(deliveryId)}`,
    );
  }

  /**
   * `POST /webhooks/{webhook}/block` — the platform kill-switch.
   * Sets `is_active = 0` and stamps `blocked_at` / `blocked_by_admin_id` /
   * `block_reason`. `reason` is required (max 500); `tenant_id` is
   * **prohibited** by `BlockWebhookRequest` and is never sent.
   */
  block(
    id: number,
    payload: WebhookBlockPayload,
    options: WebhookWriteOptions = {},
  ): Observable<TenantWebhook | undefined> {
    return this.api.post<TenantWebhook>(`${this.resourcePath}/${id}/block`, payload, options);
  }

  /**
   * `POST /webhooks/{webhook}/unblock` — **no request body**.
   *
   * Clears `blocked_at` / `blocked_by_admin_id` / `block_reason` only. It does
   * **not** restore `is_active` and does **not** clear `disabled_at`, so the
   * confirmation copy must say so.
   */
  unblock(id: number, options: WebhookWriteOptions = {}): Observable<TenantWebhook | undefined> {
    return this.api.post<TenantWebhook>(`${this.resourcePath}/${id}/unblock`, undefined, options);
  }
}
