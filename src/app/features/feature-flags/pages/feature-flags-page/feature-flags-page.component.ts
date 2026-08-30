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
import { FEATURE_FLAG_PERMISSIONS } from '../../feature-flags.permissions';
import { FeatureFlag } from '../../services/feature-flags-api.service';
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
    TranslatePipe,
    MatCardModule,
    MatSlideToggleModule,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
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

  readonly permissionsMap = FEATURE_FLAG_PERMISSIONS;
  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly flags = signal<readonly FeatureFlag[]>([]);
  /** Keys with an in-flight toggle, so each row disables itself while saving. */
  readonly savingKeys = signal<readonly string[]>([]);

  readonly readOnly = computed(
    () =>
      !this.permissions.has(this.session.admin()?.role, FEATURE_FLAG_PERMISSIONS.manage),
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
      total: flags.length,
      enabled: flags.filter((flag) => flag.is_enabled).length,
      platform: flags.filter((flag) => flag.scope === 'platform').length,
      tenant: flags.filter((flag) => flag.scope === 'tenant').length,
    } as const;
  });

  constructor() {
    this.reload();
  }

  reload(): void {
    this.status.set('loading');
    this.api
      .all()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (flags) => {
          this.flags.set(flags ?? []);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  isSaving(key: string): boolean {
    return this.savingKeys().includes(key);
  }

  flagLabel(flag: FeatureFlag): string {
    return this.flagLabels()[flag.key] ?? flag.display_name;
  }

  toggle(flag: FeatureFlag, isEnabled: boolean): void {
    if (this.readOnly() || this.isSaving(flag.key)) {
      return;
    }

    this.savingKeys.set([...this.savingKeys(), flag.key]);
    this.api
      .update(flag.key, { is_enabled: isEnabled })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.savingKeys.set(this.savingKeys().filter((key) => key !== flag.key));
          this.flags.set(
            this.flags().map((row) => (row.key === flag.key ? (updated ?? row) : row)),
          );
          this.toast.success('featureFlags.updated');
        },
        error: (error: ApiError) => {
          this.savingKeys.set(this.savingKeys().filter((key) => key !== flag.key));
          // The toggle snaps back because the model was never changed.
          this.toast.error(
            error.statusCode === 422 || error.statusCode < 500
              ? error.message || 'errors.generic'
              : 'errors.server',
          );
        },
      });
  }

  private translatedDynamicLabel(key: string, fallback: string): string {
    const translated = this.i18n.instant(key);
    return translated === key ? fallback : translated;
  }
}
