import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { SETTINGS_REVISION, settingsWriteOptions } from '@core/api/settings-revision';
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

  show(
    tenantId: number,
    onRevision?: (revision: string | null) => void,
  ): Observable<TenantSettingDetail | undefined> {
    return this.api
      .requestWithResponse<TenantSettingDetail>('GET', `${this.resourcePath}/${tenantId}`)
      .pipe(
        map(({ data, headers }) => {
          onRevision?.(headers.get(SETTINGS_REVISION));
          return data;
        }),
      );
  }

  update(
    tenantId: number,
    payload: TenantSettingUpdatePayload,
    revision: string | null = null,
  ): Observable<undefined> {
    return this.api.put<undefined>(
      `${this.resourcePath}/${tenantId}`,
      stripTenantIdentity(payload),
      settingsWriteOptions(revision),
    ) as Observable<undefined>;
  }

  exportSnapshot(tenantId: number): Observable<TenantSettingExport | undefined> {
    return this.api.get<TenantSettingExport>(`${this.resourcePath}/${tenantId}/export`);
  }

  importSnapshot(
    tenantId: number,
    payload: TenantSettingImportPayload,
    revision: string | null = null,
  ): Observable<TenantSettingImportResult | undefined> {
    return this.api.post<TenantSettingImportResult>(
      `${this.resourcePath}/${tenantId}/import`,
      payload,
      settingsWriteOptions(revision),
    );
  }
}

function stripTenantIdentity(
  payload: TenantSettingUpdatePayload & { tenant_id?: unknown },
): TenantSettingUpdatePayload {
  const sanitized: TenantSettingUpdatePayload = {
    ...(hasOwn(payload, 'default_locale') ? { default_locale: payload.default_locale } : {}),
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
