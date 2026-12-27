import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { DefinitionListComponent } from '@shared/components/definition-list/definition-list.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { StorefrontSettings } from '@domain/models/storefront-settings.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { STOREFRONT_SETTINGS_PERMISSIONS } from '../../storefront-settings.permissions';
import { StorefrontSettingsApiService } from '../../services/storefront-settings-api.service';
import {
  STOREFRONT_ASSET_KEYS,
  StorefrontAssetKey,
  looksJustUpserted,
  parseTenantQueryParam,
  safeAssetUrl,
} from '../storefront-settings-view';

const localizedSocialPlatforms = new Set(['facebook', 'instagram', 'tiktok', 'whatsapp']);

/** Lifecycle of this screen. Deliberately not `PageStatus`: see `status`. */
export type StorefrontViewerStatus = 'no-tenant' | 'loading' | 'ready' | 'not-found' | 'error';

/**
 * Read-only oversight of **one tenant's** storefront configuration.
 *
 * ## The tenant picker is the entry point, not a filter
 *
 * `ShowStorefrontSettingsRequest` validates the store query parameter.
 * Missing and invalid ids return **422**.
 * So the screen opens on a picker and issues no request at all until a tenant
 * has been chosen. The choice lands in the URL query (`?tenant=`) so the view
 * is shareable and survives a reload.
 *
 * ## …and the picker is the *only* way in, on purpose
 *
 * `StorefrontSettingsService::get()` may create defaults for an existing store.
 * The repository locks the tenant before creation. A store removed between
 * selection and the settings read can therefore return **404**.
 *
 * Mitigations, all of them structural:
 *
 * - There is **no free-text id input**. The only control is the tenant
 *   dropdown, backed by `GET /tenants/list-dropdown`.
 * - A `?tenant=` id arriving from the URL is **not trusted**. It is written
 *   into the picker, which resolves it against the dropdown; the fetch fires
 *   only from `selectedOptionChange`, i.e. only once the id has been matched to
 *   a real dropdown entry. An id the dropdown does not know leaves the screen
 *   in its prompt state with a "pick from the list" hint, and no request.
 * - When a row does come back looking brand-new, the screen says so — see
 *   `justUpsertedHint`.
 *
 * ## What this screen deliberately does not have
 *
 * - **No save, no edit form, no `unsavedChangesGuard`.** There is no PUT on
 *   this guard at all; writes live on the tenant surface
 *   (`Controllers/Tenant/StorefrontSettingsController`).
 * - **No home-config editor.** `home_config` is untyped tenant-storefront JSON
 *   (`App/Models/StorefrontSettings.php:46`); it renders through the shared
 *   schema-free `app-json-viewer`, same as `social_links`.
 * - **No storefront preview and no CSS rendering.** `custom_css` is
 *   tenant-authored CSS shown as inert text in a `<pre dir="ltr">` with plain
 *   interpolation. It is never bound to `[style]`, `[innerHTML]`, a `<style>`
 *   element or an iframe.
 * - **No export.** The module has no export endpoint on this guard.
 */
@Component({
  selector: 'app-storefront-settings-viewer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppImageComponent,
    ImagePreviewComponent,
    AlertComponent,
    TranslatePipe,
    EntitySelectComponent,
    EntityLinkComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    JsonViewerComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    DefinitionListComponent,
    RelativeDateComponent,
  ],
  templateUrl: './storefront-settings-viewer.component.html',
  styleUrl: './storefront-settings-viewer.component.scss',
})
export class StorefrontSettingsViewerComponent implements AfterViewInit {
  private readonly tenantScope = inject(TenantScopeService);
  private readonly api = inject(StorefrontSettingsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  private readonly picker = viewChild(EntitySelectComponent);
  private settingsRequest?: Subscription;

  readonly permissionsMap = STOREFRONT_SETTINGS_PERMISSIONS;
  readonly assetKeys = STOREFRONT_ASSET_KEYS;

  /** The initial prompt is distinct from a store that no longer exists. */
  readonly status = signal<StorefrontViewerStatus>('no-tenant');
  readonly settings = signal<StorefrontSettings | null>(null);
  readonly selectedTenant = signal<DropdownOption | null>(null);
  readonly errorMessage = signal('errors.generic');

  /**
   * The 422 branch. Rendered inline next to the picker rather than as a page
   * error, because the only cure is "choose a tenant" and the control that
   * fixes it is right there.
   */
  readonly validationMessage = signal<string | null>(null);

  /** Assets whose `<img>` failed to load, so the fallback replaces them. */
  private readonly brokenAssets = signal<ReadonlySet<StorefrontAssetKey>>(new Set());

  /** Wall-clock at which the in-flight/last request went out — see `justUpsertedHint`. */
  private readonly requestedAtMs = signal(0);

  /** A `?tenant=` id read from the URL that the dropdown has not confirmed yet. */
  private readonly pendingLinkTenantId = signal<number | null>(null);

  readonly tenantSource: EntitySelectSource = tenantPicker(this.tenantsApi);

  readonly tenantLabel = translatedComputed(() =>
    this.i18n.instant('storefrontSettings.tenant.label'),
  );
  readonly tenantPlaceholder = translatedComputed(() =>
    this.i18n.instant('storefrontSettings.tenant.placeholder'),
  );
  readonly socialLinks = computed(() => {
    const links = this.settings()?.social_links;
    if (!links || typeof links !== 'object' || Array.isArray(links)) return [];
    return Object.entries(links)
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
      .map(([platform, url]) => {
        const normalizedPlatform = platform.toLowerCase();
        return {
          platform,
          url,
          href: /^https?:\/\//i.test(url) ? safeAssetUrl(url) : null,
          labelKey: localizedSocialPlatforms.has(normalizedPlatform)
            ? `storefrontSettings.social.platforms.${normalizedPlatform}`
            : null,
        };
      });
  });
  readonly hasSocialData = computed(() => {
    const links = this.settings()?.social_links;
    return links != null && (typeof links !== 'object' || Object.keys(links).length > 0);
  });
  readonly homeSections = computed(() => {
    const config = this.settings()?.home_config;
    if (
      !config ||
      typeof config !== 'object' ||
      !('sections' in config) ||
      !Array.isArray(config.sections)
    )
      return [];
    return config.sections;
  });
  readonly hasHomeConfig = computed(() => {
    const config = this.settings()?.home_config;
    return (
      config != null &&
      typeof config === 'object' &&
      Object.keys(config).some((key) => key !== 'sections' || this.homeSections().length > 0)
    );
  });

  readonly socialLinksTitle = translatedComputed(() =>
    this.i18n.instant('storefrontSettings.sections.socialLinks'),
  );
  readonly homeConfigTitle = translatedComputed(() =>
    this.i18n.instant('storefrontSettings.sections.homeConfig'),
  );

  /**
   * The picker reports an id it could not resolve by putting `#<id>` in its
   * own text field (`entity-select.component.ts:527-533`). That is the one
   * deterministic signal that a URL-supplied id is not in the dropdown, and it
   * is what turns the prompt's copy from "choose a tenant" into "that link's
   * tenant is not in your list".
   */
  readonly unresolvedLinkTenantId = computed<number | null>(() => {
    const pending = this.pendingLinkTenantId();
    if (pending === null) {
      return null;
    }
    return this.picker()?.searchText() === `#${pending}` ? pending : null;
  });

  /**
   * "This row may have been created by opening this page."
   *
   * Honest phrasing matters: we cannot *know*. A tenant that genuinely saved
   * its settings a moment ago trips the same window. The template labels it as
   * a possibility, never as a fact.
   */
  readonly justUpsertedHint = computed(() =>
    looksJustUpserted(this.settings()?.updated_at, this.requestedAtMs()),
  );

  ngAfterViewInit(): void {
    // Restore `?tenant=` — as a *proposal* to the picker, never as a fetch.
    // `writeValue` makes the picker resolve the id against the dropdown; if it
    // matches, the picker emits `selectedOptionChange` and `onTenantSelected`
    // takes it from there. If it does not, nothing is requested.
    const scopedTenantId = this.tenantScope.tenantId();
    const proposed =
      scopedTenantId ?? parseTenantQueryParam(this.route.snapshot.queryParamMap.get('tenant'));
    if (scopedTenantId !== null) {
      this.picker()?.setDisabledState(true);
    }
    if (proposed === null) {
      return;
    }

    this.pendingLinkTenantId.set(proposed);
    this.picker()?.writeValue(proposed);
  }

  /**
   * The single fetch trigger. Fires only with a `DropdownOption` — an object
   * the tenants dropdown actually returned — which is what keeps an invented id
   * from reaching the upserting endpoint.
   */
  onTenantSelected(option: DropdownOption | null): void {
    const scopedTenantId = this.tenantScope.tenantId();
    if (scopedTenantId !== null && option?.id !== scopedTenantId) {
      return;
    }
    this.pendingLinkTenantId.set(null);

    if (!option || !Number.isInteger(option.id) || option.id <= 0) {
      this.settingsRequest?.unsubscribe();
      this.selectedTenant.set(null);
      this.settings.set(null);
      this.validationMessage.set(null);
      this.status.set('no-tenant');
      this.syncTenantQueryParam(null);
      return;
    }

    if (
      this.selectedTenant()?.id === option.id &&
      (this.status() === 'ready' || this.status() === 'loading')
    ) {
      // Re-emission of the same option (the picker echoes on resolve): the row
      // is already on screen, and re-asking would be another upsert-capable
      // round trip for nothing.
      return;
    }

    this.selectedTenant.set(option);
    if (!this.tenantScope.isScoped()) {
      this.syncTenantQueryParam(option.id);
    }
    this.load(option.id);
  }

  /** Error-state retry. Safe: the tenant is already dropdown-verified. */
  retry(): void {
    const tenantId = this.selectedTenant()?.id;
    if (tenantId !== undefined) {
      this.load(tenantId);
    }
  }

  assetUrl(key: StorefrontAssetKey): string | null {
    if (this.brokenAssets().has(key)) {
      return null;
    }
    return safeAssetUrl(this.settings()?.[key]);
  }

  /** The raw value, for the copyable text row — shown even when unsafe to load. */
  rawAssetValue(key: StorefrontAssetKey): string | null {
    const value = this.settings()?.[key];
    return typeof value === 'string' && value.trim() !== '' ? value : null;
  }

  onAssetLoadError(key: StorefrontAssetKey): void {
    this.brokenAssets.update((current) => new Set(current).add(key));
  }

  private load(tenantId: number): void {
    // The response omits tenant_id. Only the latest selection may update this view.
    this.settingsRequest?.unsubscribe();
    this.settings.set(null);
    this.status.set('loading');
    this.validationMessage.set(null);
    this.brokenAssets.set(new Set());
    this.requestedAtMs.set(Date.now());

    this.settingsRequest = this.api
      .show(tenantId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          if (!settings) {
            // A 200 with no `data` is not a contract this endpoint has; treat
            // it as a failed read rather than rendering an empty record.
            this.settings.set(null);
            this.errorMessage.set('errors.generic');
            this.status.set('error');
            return;
          }
          this.settings.set(settings);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.settings.set(null);

          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }

          // The picker can correct a missing or invalid store selection.
          if (error.statusCode === 422) {
            this.validationMessage.set(
              error.errors?.['tenant_id']?.[0] ??
                error.message ??
                'storefrontSettings.tenant.required',
            );
            this.status.set('no-tenant');
            return;
          }

          // The global interceptor also shows a permission alert on 403.
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  /**
   * Keeps the selection in the URL query. `replaceUrl` so paging back through
   * a sequence of tenant picks does not become the browser's back history.
   */
  private syncTenantQueryParam(tenantId: number | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tenant: tenantId },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
