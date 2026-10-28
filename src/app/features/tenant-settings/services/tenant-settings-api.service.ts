import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import {
  TENANT_SETTING_KEYS,
  TenantSettingDetail,
  TenantSettingExport,
  TenantSettingImportPayload,
  TenantSettingImportResult,
  TenantSettingUpdatePayload,
} from '../models/tenant-settings.model';

/**
 * `/settings/tenants/{id}` — verified against
 * Modules/Settings/routes/admin-api.php. This is a single-row tenant-scoped
 * settings resource, not a CrudApiService list resource.
 */
@Injectable({ providedIn: 'root' })
export class TenantSettingsApiService {
  private readonly api = inject(ApiClient);

  private readonly resourcePath = 'settings/tenants';

  show(tenantId: number): Observable<TenantSettingDetail | undefined> {
    return this.api.get<TenantSettingDetail>(`${this.resourcePath}/${tenantId}`);
  }

  update(tenantId: number, payload: TenantSettingUpdatePayload): Observable<undefined> {
    return this.api.put<undefined>(
      `${this.resourcePath}/${tenantId}`,
      stripTenantIdentity(payload),
    ) as Observable<undefined>;
  }

  exportSnapshot(tenantId: number): Observable<TenantSettingExport | undefined> {
    return this.api.get<TenantSettingExport>(`${this.resourcePath}/${tenantId}/export`);
  }

  importSnapshot(
    tenantId: number,
    payload: TenantSettingImportPayload,
  ): Observable<TenantSettingImportResult | undefined> {
    return this.api.post<TenantSettingImportResult>(
      `${this.resourcePath}/${tenantId}/import`,
      payload,
    );
  }
}

function stripTenantIdentity(
  payload: TenantSettingUpdatePayload & { tenant_id?: unknown },
): TenantSettingUpdatePayload {
  const sanitized: TenantSettingUpdatePayload = {
    ...(hasOwn(payload, 'currency_id') ? { currency_id: payload.currency_id } : {}),
    ...(hasOwn(payload, 'shipping_origin_country_id')
      ? { shipping_origin_country_id: payload.shipping_origin_country_id }
      : {}),
    ...(hasOwn(payload, 'shipping_origin_state_id')
      ? { shipping_origin_state_id: payload.shipping_origin_state_id }
      : {}),
    ...(hasOwn(payload, 'shipping_origin_city_id')
      ? { shipping_origin_city_id: payload.shipping_origin_city_id }
      : {}),
    ...(hasOwn(payload, 'allow_guest_checkout')
      ? { allow_guest_checkout: payload.allow_guest_checkout }
      : {}),
    ...(hasOwn(payload, 'vendor_marketplace_enabled')
      ? { vendor_marketplace_enabled: payload.vendor_marketplace_enabled }
      : {}),
    ...(hasOwn(payload, 'return_window_days')
      ? { return_window_days: payload.return_window_days }
      : {}),
    ...(hasOwn(payload, 'vendor_product_auto_publish')
      ? { vendor_product_auto_publish: payload.vendor_product_auto_publish }
      : {}),
  };

  return sanitized;
}

function hasOwn<TKey extends (typeof TENANT_SETTING_KEYS)[number]>(
  payload: TenantSettingUpdatePayload,
  key: TKey,
): boolean {
  return Object.prototype.hasOwnProperty.call(payload, key);
}
