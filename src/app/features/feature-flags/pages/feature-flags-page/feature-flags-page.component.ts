import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PageStatus } from '@shared/utils/page-status';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { FEATURE_FLAG_PERMISSIONS } from '../../feature-flags.permissions';
import { FeatureFlag, FeatureFlagPage } from '../../services/feature-flags-api.service';
import { FeatureFlagsApiService } from '../../services/feature-flags-api.service';

/**
 * Feature-flag board (`/settings/feature-flags`). Only persisted rows are
 * listed by the backend; registry flags with no row yet use their registry
 * default (false in v1) and appear once an admin flips them, which matches the
 * backend `FeatureFlagService::all()` contract.
 */
@Component({
  selector: 'app-feature-flags-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    StatusChipComponent,
    TranslatePipe,
    MatCardModule,
    MatSlideToggleModule,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    PaginatorComponent,
  ],
  templateUrl: './feature-flags-page.component.html',
  styleUrl: './feature-flags-page.component.scss',
})
export class FeatureFlagsPageComponent {
  private readonly api = inject(FeatureFlagsApiService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  readonly tenantLookup = inject(TenantLookup);

  readonly permissionsMap = FEATURE_FLAG_PERMISSIONS;
  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly page = signal<FeatureFlagPage | null>(null);
  readonly flags = computed(() => this.page()?.items ?? []);
  readonly savingIds = signal<readonly number[]>([]);

  readonly readOnly = computed(
    () => !this.permissions.has(this.session.admin()?.role, FEATURE_FLAG_PERMISSIONS.manage),
  );

  readonly scopeLabels = translatedComputed(() => ({
    platform: this.i18n.instant('featureFlags.scope.platform'),
    tenant: this.i18n.instant('featureFlags.scope.tenant'),
  }));

  readonly flagLabels = translatedComputed(() =>
    Object.fromEntries(
      this.flags().map((flag) => [
        flag.key,
        this.translatedDynamicLabel(`featureFlags.keys.${flag.key}`, flag.display_name),
      ]),
    ),
  );

  readonly flagStats = computed(() => {
    const flags = this.flags();
    return {
      total: this.page()?.pagination.total ?? 0,
      enabled: this.page()?.counts?.enabled ?? flags.filter((flag) => flag.is_enabled).length,
      platform:
        this.page()?.counts?.platform ?? flags.filter((flag) => flag.scope === 'platform').length,
      tenant: this.page()?.counts?.tenant ?? flags.filter((flag) => flag.scope === 'tenant').length,
    } as const;
  });

  constructor() {
    this.reload();
  }

  reload(
    page = this.page()?.pagination.current_page,
    perPage = this.page()?.pagination.per_page,
  ): void {
    this.status.set('loading');
    this.api
      .all(page, perPage)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.page.set(result ?? null);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  isSaving(id: number): boolean {
    return this.savingIds().includes(id);
  }

  flagLabel(flag: FeatureFlag): string {
    return this.flagLabels()[flag.key] ?? flag.display_name;
  }

  /**
   * `featureFlags.tenant` reads "Tenant #{{id}}"; the resolved name travels as
   * the `id` param so the badge shows the tenant NAME, keeping the raw `#id`
   * when the session-cached lookup misses.
   */
  tenantBadgeLabel(flag: FeatureFlag): string {
    const tenantId = flag.tenant_id;
    if (tenantId === null) {
      return this.i18n.instant('featureFlags.tenant', { id: '#' });
    }
    return this.i18n.instant('featureFlags.tenant', {
      id: this.tenantLookup.nameFor(tenantId) ?? `#${tenantId}`,
    });
  }

  toggle(flag: FeatureFlag, isEnabled: boolean): void {
    if (this.readOnly() || this.isSaving(flag.id) || flag.deprecated || flag.writable === false) {
      return;
    }

    const previous = flag.is_enabled;

    // Optimistic write. The switch has already moved itself, so `[checked]` has
    // to carry the new value or Angular sees an unchanged binding and never
    // writes anything back — which is exactly what makes a failed request leave
    // the row lying about its state. Writing it here means the revert below is a
    // real binding change the switch will honour.
    this.writeEnabled(flag, isEnabled);
    this.savingIds.update((ids) => [...ids, flag.id]);

    this.api
      .update(flag, isEnabled)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.clearSaving(flag.id);
          if (
            !updated ||
            updated.id !== flag.id ||
            updated.key !== flag.key ||
            updated.scope !== flag.scope ||
            updated.tenant_id !== flag.tenant_id
          ) {
            this.writeEnabled(flag, previous);
            this.toast.error('featureFlags.scopeMismatch');
            this.reload();
            return;
          }
          this.writeEnabled(updated, updated.is_enabled);
          this.toast.success('featureFlags.updated');
        },
        error: (error: ApiError) => {
          this.clearSaving(flag.id);
          this.writeEnabled(flag, previous);
          this.toast.error(
            error.statusCode === 422 || error.statusCode < 500
              ? error.message || 'errors.generic'
              : 'errors.server',
          );
        },
      });
  }

  private writeEnabled(flag: FeatureFlag, isEnabled: boolean): void {
    this.page.update((page) => {
      if (!page) return page;
      const current = page.items.find((row) => row.id === flag.id);
      if (!current) return page;
      const difference = Number(isEnabled) - Number(current.is_enabled);
      return {
        ...page,
        items: page.items.map((row) =>
          row.id === flag.id ? { ...flag, is_enabled: isEnabled } : row,
        ),
        counts: page.counts
          ? { ...page.counts, enabled: page.counts.enabled + difference }
          : undefined,
      };
    });
  }

  private clearSaving(id: number): void {
    this.savingIds.update((ids) => ids.filter((savingId) => savingId !== id));
  }

  private translatedDynamicLabel(key: string, fallback: string): string {
    const translated = this.i18n.instant(key);
    return translated === key ? fallback : translated;
  }
}
