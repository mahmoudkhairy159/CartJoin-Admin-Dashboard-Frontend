import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { refreshSettingsOnFocus } from '@core/api/settings-revision';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { FEATURE_FLAG_PERMISSIONS } from '@features/feature-flags/feature-flags.permissions';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { SettingsHistoryComponent } from '@shared/components/settings-history/settings-history.component';
import { TenantLookup } from '@shared/utils/tenant-lookup';

import {
  FLASH_SALE_RELEASE_PATH,
  FeatureRelease,
  FeatureReleasePolicy,
  FeatureReleasesApiService,
  ReleasePreview,
} from './feature-releases-api.service';

@Component({
  selector: 'app-feature-releases-page',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    TranslatePipe,
    ActionButtonComponent,
    AlertComponent,
    EntitySelectComponent,
    LoadingBlockComponent,
    SettingsHistoryComponent,
  ],
  templateUrl: './feature-releases-page.component.html',
  styleUrl: './feature-releases-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeatureReleasesPageComponent implements CanLeaveWithUnsavedChanges {
  private readonly api = inject(FeatureReleasesApiService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly tenantLookup = inject(TenantLookup);
  readonly tenantSource = tenantPicker(inject(TenantsApiService));
  readonly historyPath = FLASH_SALE_RELEASE_PATH;

  readonly release = signal<FeatureRelease | null>(null);
  readonly revision = computed(() => (this.release() ? String(this.release()!.revision) : null));
  readonly readOnly = computed(
    () => !this.permissions.has(this.session.admin()?.role, FEATURE_FLAG_PERMISSIONS.manage),
  );
  readonly canLookupTenants = computed(() =>
    this.permissions.has(this.session.admin()?.role, 'tenants.show'),
  );
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly previewing = signal(false);
  readonly dirty = signal(false);
  readonly conflict = signal(false);
  readonly error = signal('');
  readonly tenantIds = signal<number[]>([]);
  readonly preview = signal<ReleasePreview | null>(null);
  readonly tenantToAdd = new FormControl<number | null>(null);
  readonly tenantToPreview = new FormControl<number | null>(null);
  readonly form = new FormGroup({
    enabled: new FormControl(true, { nonNullable: true }),
    percentage: new FormControl<number | null>(0, [
      Validators.required,
      Validators.min(0),
      Validators.max(100),
    ]),
    owner: new FormControl('', { nonNullable: true, validators: Validators.maxLength(120) }),
    expiry: new FormControl('', { nonNullable: true }),
    reason: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(500)],
    }),
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.markEdited());
    this.tenantToPreview.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.preview.set(null));
    this.reload();
    refreshSettingsOnFocus(
      () => !this.dirty() && !this.saving() && !this.previewing(),
      () => this.reload(),
    );
  }

  hasUnsavedChanges(): boolean {
    return this.dirty() && !this.saving();
  }

  reload(): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (release) => {
          if (release) this.apply(release);
          else this.error.set('errors.generic');
          this.loading.set(false);
        },
        error: (error: ApiError) => {
          this.error.set(error.message);
          this.loading.set(false);
        },
      });
  }

  addTenant(id: number | null): void {
    if (this.readOnly() || this.saving() || id === null || !Number.isSafeInteger(id) || id < 1)
      return;
    if (!this.tenantIds().includes(id)) {
      this.tenantIds.update((ids) => [...ids, id].sort((left, right) => left - right));
      this.markEdited();
    }
    this.tenantToAdd.reset();
  }

  removeTenant(id: number): void {
    if (this.readOnly() || this.saving()) return;
    this.tenantIds.update((ids) => ids.filter((candidate) => candidate !== id));
    this.markEdited();
  }

  dryRun(): void {
    const tenantId = this.tenantToPreview.value;
    const candidate = this.dirty() ? this.policy() : undefined;
    if (
      tenantId === null ||
      !Number.isSafeInteger(tenantId) ||
      tenantId < 1 ||
      this.previewing() ||
      candidate === null
    )
      return;
    this.previewing.set(true);
    this.error.set('');
    this.api
      .preview(tenantId, candidate)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (this.tenantToPreview.value === tenantId) this.preview.set(result ?? null);
          this.previewing.set(false);
        },
        error: (error: ApiError) => {
          this.error.set(error.message);
          this.previewing.set(false);
        },
      });
  }

  save(): void {
    const release = this.release();
    const policy = this.policy();
    const reason = this.form.controls.reason.value.trim();
    if (
      !release ||
      this.readOnly() ||
      this.saving() ||
      this.previewing() ||
      this.conflict() ||
      !this.dirty()
    )
      return;
    if (
      !policy ||
      !reason ||
      this.form.invalid ||
      (policy.enabled &&
        (!policy.owner || !policy.expires_at || Date.parse(policy.expires_at) <= Date.now()))
    ) {
      this.error.set('featureReleases.invalid');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api
      .update(policy, reason, release.revision)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          if (updated) this.apply(updated);
          this.toast.success('featureReleases.saved');
          this.saving.set(false);
        },
        error: (error: ApiError) => {
          this.conflict.set(error.statusCode === 409);
          this.error.set(this.conflict() ? 'settingsRevision.conflict' : error.message);
          this.saving.set(false);
        },
      });
  }

  private apply(release: FeatureRelease): void {
    this.release.set(release);
    this.tenantIds.set(release.tenant_ids);
    this.form.reset(
      {
        enabled: release.enabled,
        percentage: release.percentage,
        owner: release.owner ?? '',
        expiry: localDateTime(release.expires_at),
        reason: '',
      },
      { emitEvent: false },
    );
    this.dirty.set(false);
    this.conflict.set(false);
    this.preview.set(null);
  }

  private markEdited(): void {
    this.dirty.set(true);
    this.preview.set(null);
  }

  private policy(): FeatureReleasePolicy | null {
    const { enabled, percentage, owner, expiry } = this.form.getRawValue();
    const expiresAt = expiry ? new Date(expiry) : null;
    if (
      percentage === null ||
      !Number.isInteger(percentage) ||
      percentage < 0 ||
      percentage > 100 ||
      (expiresAt && !Number.isFinite(expiresAt.getTime()))
    )
      return null;
    return {
      enabled,
      percentage,
      tenant_ids: this.tenantIds(),
      owner: owner.trim() || null,
      expires_at: expiresAt?.toISOString() ?? null,
    };
  }
}

function localDateTime(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}
