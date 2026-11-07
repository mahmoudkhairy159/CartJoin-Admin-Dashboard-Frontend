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
import { CONFIG_PERMISSIONS } from '../../core.permissions';
import { CoreConfigEntry, CoreConfigMap } from '../../models/core-config.models';
import { CoreConfigApiService } from '../../services/core-config-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';

const CONFIG_EDITOR_SECTION_ORDER = [
  'general',
  'contact',
  'social_media',
  'mobile_app',
  'restrictions',
  'terms_privacy',
] as const;

type ConfigEditorSection = (typeof CONFIG_EDITOR_SECTION_ORDER)[number];

@Component({
  selector: 'app-configs-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    TranslatePipe,
    MatCardModule,
    ErrorStateComponent,
    LoadingBlockComponent,
    SettingsFormComponent,
  ],
  templateUrl: './configs-page.component.html',
  styleUrl: './configs-page.component.scss',
})
export class ConfigsPageComponent implements CanLeaveWithUnsavedChanges {
  private readonly api = inject(CoreConfigApiService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly settingsForm = viewChild(SettingsFormComponent);

  readonly permissionsMap = CONFIG_PERMISSIONS;
  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly dirty = signal(false);
  readonly configs = signal<CoreConfigMap>({});
  readonly readOnly = computed(
    () => !this.permissions.has(this.session.admin()?.role, CONFIG_PERMISSIONS.update),
  );

  readonly entries = computed<readonly SettingsFormEntry[]>(() =>
    Object.values(this.configs()).map(toEditorEntry).sort(compareConfigs),
  );

  readonly sectionLabels = translatedComputed(() =>
    Object.fromEntries(
      CONFIG_EDITOR_SECTION_ORDER.map((section) => [
        section,
        this.i18n.instant(`configs.sections.${section}`),
      ]),
    ),
  );

  readonly panelTitles = translatedComputed(() =>
    Object.fromEntries(
      CONFIG_EDITOR_SECTION_ORDER.map((section) => [
        section,
        this.i18n.instant(`configs.panels.${section}`),
      ]),
    ),
  );

  readonly localeLabels = translatedComputed(() => ({
    en: this.i18n.instant('settingsForm.locales.en'),
    ar: this.i18n.instant('settingsForm.locales.ar'),
  }));

  readonly sectionOrder = CONFIG_EDITOR_SECTION_ORDER;

  readonly sectionIcons: Record<ConfigEditorSection, string> = {
    general: 'ri-settings-3-line',
    contact: 'ri-contacts-line',
    social_media: 'ri-share-line',
    mobile_app: 'ri-smartphone-line',
    restrictions: 'ri-shield-keyhole-line',
    terms_privacy: 'ri-file-text-line',
  };

  readonly sectionDescriptions = translatedComputed(() =>
    Object.fromEntries(
      CONFIG_EDITOR_SECTION_ORDER.map((section) => [
        section,
        this.i18n.instant(`configs.descriptions.${section}`),
      ]),
    ),
  );

  readonly fieldHints = translatedComputed(() =>
    Object.fromEntries(
      [
        'maintenance_mode',
        'auth_user_otp_resend_cooldown_seconds',
        'auto_delete_notifications',
        'mobile_app_client_guest_mode',
        'map_latitude',
        'map_longitude',
      ].map((key) => [key, this.i18n.instant(`configs.hints.${key}`)]),
    ),
  );

  readonly labels = translatedComputed(() =>
    Object.fromEntries(
      this.entries().map((entry) => {
        // ngx-translate returns the key itself when a translation is missing —
        // a truthy string — so `|| display_name` never fired. Compare against
        // the key to make the backend display name a real fallback.
        const key = `configs.keys.${entry.key}`;
        const translated = this.i18n.instant(key);
        return [entry.key, translated !== key ? translated : entry.display_name];
      }),
    ),
  );

  constructor() {
    this.reload();
  }

  hasUnsavedChanges(): boolean {
    return this.dirty() && !this.submitting();
  }

  reload(): void {
    this.status.set('loading');
    this.formError.set(null);
    this.api
      .getConfigs()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (configs) => {
          this.configs.set(configs ?? {});
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  save(patch: Record<string, unknown>): void {
    if (this.readOnly() || Object.keys(patch).length === 0 || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);
    this.api
      .saveConfigs(patch)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.toast.success('configs.form.updated');
          this.dirty.set(false);
          this.reload();
        },
        error: (error: ApiError) => {
          this.submitting.set(false);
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
}

function compareConfigs(left: SettingsFormEntry, right: SettingsFormEntry): number {
  const leftSection = CONFIG_EDITOR_SECTION_ORDER.indexOf(left.section as ConfigEditorSection);
  const rightSection = CONFIG_EDITOR_SECTION_ORDER.indexOf(right.section as ConfigEditorSection);
  const sectionCompare =
    (leftSection === -1 ? Number.MAX_SAFE_INTEGER : leftSection) -
    (rightSection === -1 ? Number.MAX_SAFE_INTEGER : rightSection);
  return sectionCompare || left.key.localeCompare(right.key);
}

function toEditorEntry(entry: CoreConfigEntry): SettingsFormEntry {
  return {
    ...entry,
    section: editorSectionFor(entry),
  };
}

function editorSectionFor(entry: CoreConfigEntry): ConfigEditorSection {
  if (entry.section === 'terms' || entry.section === 'client_terms') {
    return 'terms_privacy';
  }

  if (entry.section === 'client_mobile' || entry.section === 'mobile') {
    return 'mobile_app';
  }

  if (
    entry.key.includes('link') ||
    ['facebook_link', 'instagram_link', 'twitter_link', 'linkedin_link', 'tiktok_link'].includes(
      entry.key,
    )
  ) {
    return 'social_media';
  }

  if (entry.section === 'contacts') {
    return 'contact';
  }

  if (
    entry.key === 'maintenance_mode' ||
    entry.key.startsWith('auth_user_') ||
    entry.key.startsWith('auto_delete_notifications')
  ) {
    return 'restrictions';
  }

  return 'general';
}
