import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, finalize, interval } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

import { parseTenantIds } from './feature-release-form';
import {
  FeatureRelease,
  FeatureReleaseHealth,
  FeatureReleasesApiService,
} from './feature-releases-api.service';

const NOTICE_TITLE_LIMIT = 140;
const NOTICE_BODY_LIMIT = 2000;
const NOTICE_RECIPIENT_LIMIT = 50;

@Component({
  selector: 'app-feature-release-operations',
  imports: [
    ActionButtonComponent,
    AlertComponent,
    DatePipe,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './feature-release-operations.component.html',
  styleUrl: './feature-rollout-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeatureReleaseOperationsComponent {
  private readonly api = inject(FeatureReleasesApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly confirm = createConfirmAction();
  private request = 0;

  readonly release = input.required<FeatureRelease>();
  readonly canCommunicate = input(false);
  readonly blocked = input(false);
  readonly pending = output<boolean>();
  readonly noticeEditing = output<boolean>();
  readonly refreshRelease = output<void>();

  readonly health = signal<FeatureReleaseHealth | null>(null);
  readonly healthError = signal(false);
  readonly healthCheckedAt = signal<Date | null>(null);
  readonly loading = signal(false);
  readonly editing = signal(false);
  readonly sending = signal(false);
  readonly noticeError = signal('');
  readonly noticeConflict = signal(false);
  readonly canPublish = computed(() => {
    const health = this.health();
    return (
      this.canCommunicate() &&
      this.release().completed &&
      health?.completed &&
      health.revision === this.release().revision &&
      health.notice === null &&
      !this.healthError()
    );
  });
  readonly titleLimit = NOTICE_TITLE_LIMIT;
  readonly bodyLimit = NOTICE_BODY_LIMIT;
  readonly form = new FormGroup({
    enTitle: this.control(NOTICE_TITLE_LIMIT),
    arTitle: this.control(NOTICE_TITLE_LIMIT),
    enBody: this.control(NOTICE_BODY_LIMIT),
    arBody: this.control(NOTICE_BODY_LIMIT),
    recipients: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  private readonly scope = computed(() => `${this.release().key}:${this.release().revision}`);

  constructor() {
    effect(() => {
      this.scope();
      untracked(() => this.refresh());
    });
    interval(30_000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.document.visibilityState === 'visible' && !this.sending()) this.refresh();
      });
  }

  refresh(): void {
    const request = ++this.request;
    const scope = this.scope();
    this.loading.set(true);
    this.api
      .health(this.release().key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (health) => {
          if (request !== this.request || scope !== this.scope()) return;
          this.health.set(health ?? null);
          this.healthError.set(!health);
          this.healthCheckedAt.set(new Date());
          this.loading.set(false);
        },
        error: () => {
          if (request !== this.request || scope !== this.scope()) return;
          this.healthError.set(true);
          this.loading.set(false);
        },
      });
  }

  editNotice(): void {
    if (!this.canPublish() || this.blocked()) return;
    this.form.reset();
    this.noticeError.set('');
    this.noticeConflict.set(false);
    this.editing.set(true);
    this.noticeEditing.emit(true);
  }

  cancelNotice(): void {
    if (this.sending()) return;
    this.clearNotice();
  }

  publishNotice(): void {
    const key = this.release().key;
    const revision = this.release().revision;
    const { enTitle, arTitle, enBody, arBody, recipients } = this.form.getRawValue();
    const tenantIds = parseTenantIds(recipients);
    if (!this.editing() || this.blocked() || !this.canPublish() || this.sending()) return;
    if (
      this.form.invalid ||
      !enTitle.trim() ||
      !arTitle.trim() ||
      !enBody.trim() ||
      !arBody.trim() ||
      !tenantIds?.length ||
      tenantIds.length > NOTICE_RECIPIENT_LIMIT
    ) {
      this.noticeError.set('featureReleases.operations.invalidNotice');
      return;
    }
    this.confirm.run(
      {
        title: 'featureReleases.operations.publish',
        body: 'featureReleases.operations.confirmNotice',
        bodyParams: { count: tenantIds.length },
        confirmLabel: 'featureReleases.operations.publish',
      },
      () => {
        if (
          key !== this.release().key ||
          revision !== this.release().revision ||
          !this.canPublish() ||
          !this.editing() ||
          this.sending() ||
          this.blocked()
        )
          return EMPTY;
        this.noticeError.set('');
        this.noticeConflict.set(false);
        this.sending.set(true);
        this.pending.emit(true);
        return this.api
          .publishNotice(
            key,
            {
              title: { en: enTitle.trim(), ar: arTitle.trim() },
              body: { en: enBody.trim(), ar: arBody.trim() },
              tenant_ids: tenantIds,
            },
            revision,
          )
          .pipe(
            finalize(() => {
              this.sending.set(false);
              if (!this.destroyRef.destroyed) this.pending.emit(false);
            }),
          );
      },
      {
        success: 'featureReleases.operations.noticeQueued',
        onSuccess: () => {
          this.clearNotice();
          this.refresh();
        },
        onError: (error: ApiError) => {
          this.noticeConflict.set(
            error.statusCode === 409 &&
              !!error.errors?.['code']?.includes('settings_revision_conflict'),
          );
          this.noticeError.set(
            this.noticeConflict()
              ? 'settingsRevision.conflict'
              : (Object.values(error.errors ?? {}).flat()[0] ?? error.message),
          );
          return true;
        },
      },
    );
  }

  private clearNotice(): void {
    this.editing.set(false);
    this.form.reset();
    this.noticeError.set('');
    this.noticeConflict.set(false);
    this.noticeEditing.emit(false);
  }

  private control(maxLength: number): FormControl<string> {
    return new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(maxLength)],
    });
  }
}
