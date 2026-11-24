import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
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
import { EMPTY, Observable, finalize, interval, tap } from 'rxjs';

import { refreshSettingsOnFocus } from '@core/api/settings-revision';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { SettingsHistoryComponent } from '@shared/components/settings-history/settings-history.component';
import { TenantLookup } from '@shared/utils/tenant-lookup';

import {
  FLASH_SALE_RELEASE_KEY,
  FeatureRelease,
  FeatureReleasePolicy,
  FeatureReleasesApiService,
  ReleasePreview,
  featureReleasePath,
} from './feature-releases-api.service';
import { FEATURE_RELEASE_PERMISSIONS } from './feature-release.permissions';
import { localDateTime, optionalIsoDate, parseTenantIds } from './feature-release-form';
import { FeatureRolloutPanelComponent, RolloutMutation } from './feature-rollout-panel.component';
import { FeatureReleaseOperationsComponent } from './feature-release-operations.component';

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
    FeatureReleaseOperationsComponent,
    FeatureRolloutPanelComponent,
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
  private readonly document = inject(DOCUMENT);
  private readonly confirm = createConfirmAction();
  private readRequest = 0;
  private previewRequest = 0;
  private catalogueLoading = false;
  readonly tenantLookup = inject(TenantLookup);
  readonly tenantSource = tenantPicker(inject(TenantsApiService));
  readonly releaseKey = signal(FLASH_SALE_RELEASE_KEY);
  readonly catalogue = signal<readonly FeatureRelease[]>([]);
  readonly historyPath = computed(() => featureReleasePath(this.releaseKey()));

  readonly release = signal<FeatureRelease | null>(null);
  readonly revision = computed(() => (this.release() ? String(this.release()!.revision) : null));
  readonly role = computed(() => this.session.admin()?.role);
  readonly actorId = computed(() => this.session.admin()?.id ?? null);
  readonly readOnly = computed(
    () => !FEATURE_RELEASE_PERMISSIONS.manage.some((key) => this.permissions.has(this.role(), key)),
  );
  readonly canApprove = computed(() =>
    this.permissions.has(this.role(), FEATURE_RELEASE_PERMISSIONS.approve),
  );
  readonly canEmergency = computed(() =>
    this.permissions.has(this.role(), FEATURE_RELEASE_PERMISSIONS.emergency),
  );
  readonly canCommunicate = computed(() =>
    this.permissions.has(this.role(), FEATURE_RELEASE_PERMISSIONS.communicate),
  );
  readonly canLookupTenants = computed(() =>
    this.permissions.has(this.session.admin()?.role, 'tenants.show'),
  );
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly previewing = signal(false);
  readonly restoring = signal(false);
  readonly editingDraft = signal(false);
  readonly editingNotice = signal(false);
  readonly sendingNotice = signal(false);
  readonly busy = computed(
    () => this.saving() || this.previewing() || this.restoring() || this.sendingNotice(),
  );
  readonly supportsRollout = computed(() => this.release()?.rollout !== undefined);
  readonly policyAvailable = computed(() => this.release()?.policy_available !== false);
  readonly openRollout = computed(() => {
    const status = this.release()?.rollout?.status;
    return !!status && status !== 'completed' && status !== 'rolled_back';
  });
  readonly canPreview = computed(
    () => this.policyAvailable() && (!this.supportsRollout() || this.canLookupTenants()),
  );
  readonly dirty = signal(false);
  readonly conflict = signal(false);
  readonly error = signal('');
  readonly readError = signal('');
  readonly tenantIds = signal<number[]>([]);
  readonly preview = signal<ReleasePreview | null>(null);
  readonly previewSource = signal<'stage' | 'policy'>('policy');
  readonly previewedAt = signal<Date | null>(null);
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
    exclusions: new FormControl('', { nonNullable: true }),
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
      .subscribe(() => this.clearPreview());
    this.reload();
    refreshSettingsOnFocus(
      () => this.canRefresh(),
      () => this.reload(),
    );
    interval(30_000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.document.visibilityState === 'visible' && this.canRefresh()) this.reload();
      });
  }

  hasUnsavedChanges(): boolean {
    return (
      this.dirty() ||
      this.editingDraft() ||
      this.editingNotice() ||
      this.saving() ||
      this.restoring() ||
      this.sendingNotice()
    );
  }

  reload(manual = false): void {
    if (this.busy()) return;
    const request = ++this.readRequest;
    this.loading.set(true);
    if (manual) this.error.set('');
    this.api
      .get(this.releaseKey())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (release) => {
          if (request !== this.readRequest) return;
          this.loading.set(false);
          if (!release) {
            this.readError.set('errors.generic');
            return;
          }
          this.readError.set('');
          if (!manual && (this.dirty() || this.editingDraft() || this.editingNotice())) {
            if (this.release()?.revision !== release.revision) {
              this.handleMutationError({ statusCode: 409, message: 'settingsRevision.conflict' });
            }
            return;
          }
          this.apply(release);
          this.loadCatalogue();
        },
        error: (error: ApiError) => {
          if (request !== this.readRequest) return;
          this.readError.set(error.message);
          this.loading.set(false);
        },
      });
  }

  discardPolicy(): void {
    const policy = this.release();
    if (this.busy() || !policy) return;
    if (this.conflict()) {
      this.reload(true);
      return;
    }
    this.error.set('');
    this.apply(policy);
    this.clearPreview();
  }

  selectRelease(key: string): void {
    if (
      this.busy() ||
      this.dirty() ||
      this.editingDraft() ||
      this.editingNotice() ||
      key === this.releaseKey() ||
      !this.catalogue().some((release) => release.key === key)
    )
      return;
    this.release.set(null);
    this.clearPreview();
    this.releaseKey.set(key);
    this.reload(true);
  }

  addTenant(id: number | null): void {
    if (
      this.readOnly() ||
      this.busy() ||
      this.editingDraft() ||
      this.editingNotice() ||
      id === null ||
      !Number.isSafeInteger(id) ||
      id < 1
    )
      return;
    if (!this.tenantIds().includes(id)) {
      this.tenantIds.update((ids) => [...ids, id].sort((left, right) => left - right));
      this.markEdited();
    }
    this.tenantToAdd.reset();
  }

  removeTenant(id: number): void {
    if (this.readOnly() || this.busy() || this.editingDraft() || this.editingNotice()) return;
    this.tenantIds.update((ids) => ids.filter((candidate) => candidate !== id));
    this.markEdited();
  }

  dryRun(stage?: FeatureReleasePolicy): void {
    const tenantId = this.tenantToPreview.value;
    const candidate = stage ?? (this.dirty() ? this.policy() : undefined);
    if (
      tenantId === null ||
      !Number.isSafeInteger(tenantId) ||
      tenantId < 1 ||
      this.busy() ||
      !this.canPreview() ||
      candidate === null
    )
      return;
    this.clearPreview();
    const request = this.previewRequest;
    this.previewing.set(true);
    this.error.set('');
    const key = this.releaseKey();
    const request$ =
      key === FLASH_SALE_RELEASE_KEY
        ? this.api.preview(tenantId, candidate)
        : this.api.preview(tenantId, candidate, key);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (request === this.previewRequest && this.tenantToPreview.value === tenantId && result) {
          this.preview.set(result);
          this.previewSource.set(stage ? 'stage' : 'policy');
          this.previewedAt.set(new Date());
          if (stage) this.document.getElementById('release-preview-heading')?.focus();
        }
        this.previewing.set(false);
      },
      error: (error: ApiError) => {
        if (request === this.previewRequest) this.error.set(error.message);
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
      !this.policyAvailable() ||
      this.busy() ||
      this.editingDraft() ||
      this.editingNotice() ||
      release.completed ||
      this.conflict() ||
      !this.dirty()
    )
      return;
    if (
      !policy ||
      !reason ||
      this.form.invalid ||
      (this.openRollout() && policy.enabled) ||
      (policy.enabled &&
        (!policy.owner || !policy.expires_at || Date.parse(policy.expires_at) <= Date.now()))
    ) {
      this.error.set('featureReleases.invalid');
      return;
    }

    this.runMutation(
      () =>
        this.releaseKey() === FLASH_SALE_RELEASE_KEY
          ? this.api.update(policy, reason, release.revision)
          : this.api.update(policy, reason, release.revision, this.releaseKey()),
      (updated) =>
        updated.rollout?.status === 'pending_approval'
          ? 'featureReleases.rollout.pending'
          : 'featureReleases.saved',
    );
  }

  changeRollout(change: RolloutMutation): void {
    const release = this.release();
    if (
      !release ||
      !this.policyAvailable() ||
      this.busy() ||
      this.dirty() ||
      this.editingNotice() ||
      this.conflict()
    )
      return;
    const revision = release.revision;
    const key = this.releaseKey();
    if (change.kind === 'draft') {
      if (!this.readOnly()) {
        this.runMutation(
          () => this.api.saveDraft(key, change.draft, change.rolloutId, revision),
          () => 'featureReleases.rollout.draftSaved',
        );
      }
      return;
    }

    const approving =
      change.action === 'approve' || (change.kind === 'transition' && change.action === 'complete');
    const canAct = approving
      ? this.canApprove()
      : change.action === 'rollback'
        ? this.canApprove() || !this.readOnly()
        : change.action === 'emergency-disable'
          ? this.canEmergency()
          : !this.readOnly();
    if (!canAct || this.editingDraft()) return;
    const request =
      change.kind === 'transition'
        ? () => this.api.transition(key, change.rolloutId, change.action, change.reason, revision)
        : () => this.api.releaseAction(key, change.action, change.reason, revision);
    const action = change.action;
    const confirmRequired =
      action === 'submit' ||
      action === 'approve' ||
      action === 'rollback' ||
      action === 'complete' ||
      action === 'emergency-disable';
    if (confirmRequired) {
      this.confirm.run(
        {
          title: `featureReleases.rollout.actions.${action}`,
          body: `featureReleases.rollout.confirm.${action}`,
          confirmLabel: `featureReleases.rollout.actions.${action}`,
          destructive: action === 'rollback' || action === 'emergency-disable',
        },
        () =>
          this.releaseKey() === key &&
          this.release()?.revision === revision &&
          !this.busy() &&
          !this.dirty() &&
          !this.editingDraft() &&
          !this.editingNotice()
            ? this.mutation(request)
            : EMPTY,
        {
          success: 'featureReleases.rollout.updated',
          onError: (error: ApiError) => this.handleMutationError(error),
        },
      );
      return;
    }
    this.runMutation(request, () => 'featureReleases.rollout.updated');
  }

  private canRefresh(): boolean {
    return (
      !this.busy() &&
      !this.dirty() &&
      !this.editingDraft() &&
      !this.editingNotice() &&
      !this.conflict() &&
      !this.loading()
    );
  }

  private loadCatalogue(): void {
    if (!this.supportsRollout() || this.catalogueLoading || this.catalogue().length) return;
    this.catalogueLoading = true;
    this.api
      .list()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.catalogueLoading = false;
        }),
      )
      .subscribe({
        next: (releases) => this.catalogue.set(releases ?? []),
        error: () => this.error.set('featureReleases.catalogueUnavailable'),
      });
  }

  private runMutation(
    request: () => Observable<FeatureRelease | undefined>,
    success: (updated: FeatureRelease) => string,
  ): void {
    this.mutation(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          if (updated) this.toast.success(success(updated));
        },
        error: (error: ApiError) => this.handleMutationError(error),
      });
  }

  private mutation(request: () => Observable<FeatureRelease | undefined>) {
    this.readRequest++;
    this.loading.set(false);
    this.saving.set(true);
    this.error.set('');
    return request().pipe(
      tap((updated) => {
        if (updated) this.apply(updated);
        else this.error.set('errors.generic');
      }),
      finalize(() => this.saving.set(false)),
    );
  }

  private handleMutationError(error: ApiError): boolean {
    this.conflict.set(
      error.statusCode === 409 &&
        (error.errors?.['code']?.includes('settings_revision_conflict') ||
          !error.message ||
          error.message === 'settingsRevision.conflict'),
    );
    this.error.set(
      this.conflict()
        ? 'settingsRevision.conflict'
        : error.errors?.['code']
          ? error.message
          : (Object.values(error.errors ?? {}).flat()[0] ?? error.message),
    );
    return true;
  }

  private apply(release: FeatureRelease): void {
    const previous = this.release();
    this.release.set(release);
    this.tenantIds.set(release.tenant_ids);
    this.form.reset(
      {
        enabled: release.enabled,
        percentage: release.percentage,
        owner: release.owner ?? '',
        expiry: localDateTime(release.expires_at),
        exclusions: (release.excluded_tenant_ids ?? []).join(', '),
        reason: '',
      },
      { emitEvent: false },
    );
    this.dirty.set(false);
    this.conflict.set(false);
    if (
      !previous ||
      previous.revision !== release.revision ||
      previous.expired !== release.expired ||
      previous.deployment_override !== release.deployment_override
    )
      this.clearPreview();
  }

  private markEdited(): void {
    this.dirty.set(true);
    this.clearPreview();
  }

  private clearPreview(): void {
    this.previewRequest++;
    this.preview.set(null);
    this.previewedAt.set(null);
  }

  private policy(): FeatureReleasePolicy | null {
    const { enabled, percentage, owner, expiry, exclusions } = this.form.getRawValue();
    const expiresAt = optionalIsoDate(expiry);
    const excluded = parseTenantIds(exclusions);
    if (
      percentage === null ||
      !Number.isInteger(percentage) ||
      percentage < 0 ||
      percentage > 100 ||
      expiresAt === undefined ||
      excluded === null ||
      excluded.length > 1000 ||
      this.tenantIds().length > 1000 ||
      this.tenantIds().some((id) => excluded.includes(id))
    )
      return null;
    return {
      enabled,
      percentage,
      tenant_ids: this.tenantIds(),
      owner: owner.trim() || null,
      expires_at: expiresAt,
      ...(this.supportsRollout() ? { excluded_tenant_ids: excluded } : {}),
    };
  }
}
