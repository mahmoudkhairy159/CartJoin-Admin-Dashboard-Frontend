import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionService } from '@core/authorization/permission.service';
import { refreshSettingsOnFocus } from '@core/api/settings-revision';
import { SessionStore } from '@core/auth/session.store';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import {
  SettingsFormComponent,
  SettingsFormEntry,
} from '@shared/components/settings-form/settings-form.component';
import { PageStatus } from '@shared/utils/page-status';
import { PlatformSettingFormEntry } from '../../services/platform-settings-api.service';
import { PlatformSettingsApiService } from '../../services/platform-settings-api.service';
import { PLATFORM_SETTINGS_PERMISSIONS } from '../../platform-settings.permissions';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { SettingsHistoryComponent } from '@shared/components/settings-history/settings-history.component';

/**
 * Platform-wide settings editor (`/settings/platform`), reusing the shared
 * settings-form used by Core configs. Entries arrive section-grouped from the
 * backend registry; unknown sections fall back to a "general" bucket so new
 * registry sections still render.
 */
@Component({
  selector: 'app-platform-settings-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    ActionButtonComponent,
    SettingsHistoryComponent,
    TranslatePipe,
    MatCardModule,
    ErrorStateComponent,
    LoadingBlockComponent,
    SettingsFormComponent,
  ],
  templateUrl: './platform-settings-page.component.html',
  styleUrl: './platform-settings-page.component.scss',
})
export class PlatformSettingsPageComponent implements CanLeaveWithUnsavedChanges {
  private readonly api = inject(PlatformSettingsApiService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly settingsForm = viewChild(SettingsFormComponent);

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly dirty = signal(false);
  readonly settingsRevision = signal<string | null>(null);
  readonly revisionConflict = signal(false);
  readonly settings = signal<readonly PlatformSettingFormEntry[]>([]);

  readonly readOnly = computed(
    () => !this.permissions.has(this.session.admin()?.role, PLATFORM_SETTINGS_PERMISSIONS.manage),
  );

  readonly entries = computed<readonly SettingsFormEntry[]>(() =>
    [...this.settings()]
      .map(({ is_encrypted: _is_encrypted, ...entry }) => entry as SettingsFormEntry)
      .sort(
        (left, right) =>
          left.section.localeCompare(right.section) || left.key.localeCompare(right.key),
      ),
  );

  readonly sectionOrder = computed<readonly string[]>(() => {
    const sections = new Set(this.entries().map((entry) => entry.section));
    return ['limits', 'payments', 'tenant_defaults']
      .filter((key) => sections.delete(key))
      .concat([...sections]);
  });

  readonly sectionLabels = translatedComputed(() =>
    Object.fromEntries(
      this.sectionOrder().map((section) => [
        section,
        this.translatedDynamicLabel(`platformSettings.sections.${section}`, section),
      ]),
    ),
  );

  readonly sectionDescriptions = translatedComputed(() =>
    Object.fromEntries(
      this.sectionOrder().map((section) => [
        section,
        this.translatedDynamicLabel(`platformSettings.descriptions.${section}`, ''),
      ]),
    ),
  );

  readonly fieldHints = translatedComputed(() =>
    Object.fromEntries(
      this.entries().map(({ key }) => [
        key,
        this.translatedDynamicLabel(`platformSettings.hints.${key}`, ''),
      ]),
    ),
  );

  readonly labels = translatedComputed(() =>
    Object.fromEntries(
      this.entries().map((entry) => [
        entry.key,
        this.translatedDynamicLabel(`platformSettings.keys.${entry.key}`, entry.display_name),
      ]),
    ),
  );

  constructor() {
    this.reload();
    refreshSettingsOnFocus(
      () =>
        this.status() === 'ready' &&
        !this.dirty() &&
        !this.submitting() &&
        !this.revisionConflict(),
      () => this.reload(),
    );
  }

  hasUnsavedChanges(): boolean {
    return this.dirty() && !this.submitting();
  }

  reload(): void {
    this.revisionConflict.set(false);
    this.status.set('loading');
    this.formError.set(null);
    this.api
      .all((revision) => this.settingsRevision.set(revision))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          this.settings.set(settings ?? []);
          this.dirty.set(false);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  save(patch: Record<string, unknown>): void {
    if (
      this.readOnly() ||
      Object.keys(patch).length === 0 ||
      this.submitting() ||
      this.revisionConflict()
    ) {
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);
    this.api
      .update(patch, this.settingsRevision())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.toast.success('platformSettings.form.updated');
          this.dirty.set(false);
          this.reload();
        },
        error: (error: ApiError) => {
          this.submitting.set(false);
          if (error.statusCode === 409) {
            this.revisionConflict.set(true);
            this.formError.set('settingsRevision.conflict');
            return;
          }
          if (error.statusCode === 422 && error.errors) {
            this.formError.set(
              this.settingsForm()?.applyValidationErrors(
                error.errors as Record<string, string[]>,
              ) ?? null,
            );
            return;
          }
          this.formError.set(
            error.statusCode >= 500 ? 'errors.server' : error.message || 'errors.generic',
          );
        },
      });
  }

  private translatedDynamicLabel(key: string, fallback: string): string {
    const translated = this.i18n.instant(key);
    return translated === key ? fallback : translated;
  }
}
