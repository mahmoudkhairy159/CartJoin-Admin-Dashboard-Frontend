import { Injectable, computed, inject, signal } from '@angular/core';

import { PAGE_RELOADER } from '@core/platform/page-reloader';
import { PreferenceStorage } from '@core/preferences/preference.storage';
import { DropdownOption } from '@domain/models/dropdown-option.model';

/** `PreferenceStorage` key (auto-prefixed to `ui.tenantScope`). */
export const TENANT_SCOPE_PREFERENCE_KEY = 'tenantScope';

/**
 * The global "tenant scope" chosen from the header picker.
 *
 * The platform admin is central and sees every tenant; this is a UI
 * convenience that narrows every list, dashboard and report to one tenant at
 * a time. It is carried on the wire as the backend's ordinary `?tenantId=`
 * list filter (appended by `tenantScopeInterceptor`), never as `X-Tenant-ID`
 * — that header belongs to the vendor portal and storefront (CLAUDE.md hard
 * rule 2).
 *
 * The selected option is persisted whole (`id`, `name`, `image_url`) so the
 * header can render the pill on first paint without a `/tenants` round trip.
 */
@Injectable({ providedIn: 'root' })
export class TenantScopeService {
  private readonly preferences = inject(PreferenceStorage);
  private readonly reloadPage = inject(PAGE_RELOADER);
  private readonly tenantSignal = signal<DropdownOption | null>(
    normalize(this.preferences.read<unknown>(TENANT_SCOPE_PREFERENCE_KEY, null)),
  );

  /** The scoped tenant, with the display fields the header pill needs. */
  readonly tenant = this.tenantSignal.asReadonly();
  readonly tenantId = computed<number | null>(() => this.tenantSignal()?.id ?? null);
  readonly isScoped = computed<boolean>(() => this.tenantSignal() !== null);

  /**
   * Selects (or, with `null`, clears) the global scope, then reloads the
   * document.
   *
   * The reload mirrors `I18nService.use()`. The scope is applied per request
   * by the interceptor, so it only affects calls made *after* the change;
   * every list, widget and chip already on screen would keep showing the old
   * tenant's data until it happened to refetch, and each of the ~30 list
   * pages carries its own URL-driven `tenantId` state that would have to be
   * reconciled one by one. Reloading makes the whole surface agree at once,
   * and is safe because the credential lives in `localStorage`. Like the
   * language switch, it discards unsaved form input.
   */
  set(option: DropdownOption | null): void {
    const next = normalize(option);
    if (sameTenant(next, this.tenantSignal())) {
      return;
    }

    this.tenantSignal.set(next);
    this.persist(next);
    this.reloadPage();
  }

  /**
   * Drops the scope without reloading — for sign-out, where the session is
   * being torn down anyway and the next administrator must not inherit it.
   */
  clear(): void {
    this.tenantSignal.set(null);
    this.persist(null);
  }

  private persist(option: DropdownOption | null): void {
    if (option) {
      this.preferences.write(TENANT_SCOPE_PREFERENCE_KEY, option);
    } else {
      this.preferences.remove(TENANT_SCOPE_PREFERENCE_KEY);
    }
  }
}

/** Keeps only the display fields, and rejects a tampered or stale stored value. */
function normalize(value: unknown): DropdownOption | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const { id, name, image_url } = value as Partial<DropdownOption>;
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0 || typeof name !== 'string') {
    return null;
  }

  return { id, name, image_url: typeof image_url === 'string' ? image_url : null };
}

function sameTenant(left: DropdownOption | null, right: DropdownOption | null): boolean {
  return (
    left?.id === right?.id && left?.name === right?.name && left?.image_url === right?.image_url
  );
}
