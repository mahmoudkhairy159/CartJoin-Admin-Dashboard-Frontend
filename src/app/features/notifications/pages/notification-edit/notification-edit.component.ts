import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { JsonValueEditorComponent } from '@cartjoin/dashboard-core/json-value-editor';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { NotificationType, NotificationTypeValues } from '@domain/enums/notification-type';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import {
  notificationChannelLabels,
  notificationStatusLabels,
  notificationTypeLabels,
} from '../../notification-display.util';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_LIST_CHANNEL,
  NOTIFICATION_STATUSES,
  NotificationChannel,
  NotificationData,
  NotificationStatus,
  UpdateNotificationPayload,
} from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import {
  NOTIFICATION_LOCALES,
  NotificationLocale,
} from '../notification-broadcast/notification-broadcast-payload';

/**
 * `PUT /notifications/{id}` — an **ops repair** form, not a message editor.
 *
 * `UpdateNotificationRequest` accepts `topic_id`, `type`, `channel`, `status`,
 * `data` and `translations`, every key `sometimes`. Two consequences shape the
 * screen:
 *
 * - **`topic_id` is not offered.** Its rule is
 *   `exists:notification_topics,id`, and there is no admin topics resource
 *   anywhere in the module's route file — so the only control possible would be
 *   a bare id box that 422s on anything the operator guesses. It is left
 *   untouched (an absent `sometimes` key is not cleared) and recorded as an open
 *   question in the feature doc.
 * - **Changing `channel` away from `database` removes the row from the list**,
 *   because the index is pinned to the in-app channel. The form says so rather
 *   than letting the record appear to vanish.
 *
 * A missing id answers **400** here, not 404 — the controller null-checks the
 * service result. Both are treated as not-found, and neither logs anyone out.
 */
@Component({
  selector: 'app-notification-edit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ActionButtonComponent,
    DetailPageComponent,
    EntityCardComponent,
    JsonValueEditorComponent,
  ],
  templateUrl: './notification-edit.component.html',
  styleUrl: './notification-edit.component.scss',
})
export class NotificationEditComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(NotificationsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly recordId = signal<number | null>(null);
  readonly recordTitle = signal('');
  readonly originalData = signal<NotificationData | null | undefined>(undefined);
  readonly replacingData = signal(false);
  readonly allowArrayData = computed(() => {
    const data = this.originalData();
    return Array.isArray(data) && data.length > 0;
  });

  readonly locales = NOTIFICATION_LOCALES;
  readonly language = this.i18n.language;
  readonly channels = NOTIFICATION_CHANNELS;
  readonly statuses = NOTIFICATION_STATUSES;
  readonly types = NotificationTypeValues;
  readonly listChannel = NOTIFICATION_LIST_CHANNEL;

  readonly form = this.fb.group({
    type: this.fb.control<NotificationType | null>(null),
    channel: this.fb.control<NotificationChannel | null>(null, Validators.required),
    status: this.fb.control<NotificationStatus | null>(null, Validators.required),
    data: this.fb.control<NotificationData | null>(null),
    translations: this.fb.group({
      en: this.fb.group({
        title: this.fb.control('', Validators.maxLength(255)),
        message: this.fb.control(''),
      }),
      ar: this.fb.group({
        title: this.fb.control('', Validators.maxLength(255)),
        message: this.fb.control(''),
      }),
    }),
  });

  readonly channelLabels = translatedComputed(() => notificationChannelLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => notificationStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => notificationTypeLabels(this.i18n));

  constructor() {
    const id = numericRouteId(this.route.snapshot.paramMap.get('id'));
    if (id === null) {
      this.status.set('not-found');
    } else {
      this.recordId.set(id);
      this.load(id);
    }
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.busy();
  }

  channelLabel(channel: NotificationChannel): string {
    return this.channelLabels()[channel] ?? channel;
  }

  statusLabel(status: NotificationStatus): string {
    return this.statusLabels()[status] ?? status;
  }

  typeLabel(type: NotificationType): string {
    return this.typeLabels()[type] ?? String(type);
  }

  /** True while the pending channel would drop the row out of the platform list. */
  leavesInAppList(): boolean {
    const channel = this.form.controls.channel.value;
    return channel !== null && channel !== this.listChannel;
  }

  controlError(path: 'channel' | 'status' | 'data'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  retry(): void {
    const id = this.recordId();
    if (id !== null) {
      this.load(id);
    }
  }

  cancel(): void {
    const id = this.recordId();
    void this.router.navigate(id === null ? ['/notifications'] : ['/notifications', id]);
  }

  backToList(): void {
    void this.router.navigate(['/notifications']);
  }

  submit(): void {
    const id = this.recordId();
    if (id === null) {
      return;
    }

    // `begin()` clears prior API errors, re-validates and marks every control
    // touched on failure — so the only thing left to do is move focus.
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    this.api
      .updateRecord(id, this.toPayload(), formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('notifications.edit.saved');
          void this.router.navigate(['/notifications', id]);
        },
        error: (error: ApiError) => {
          // 400 is this controller's "no such notification" — not a validation
          // failure — so it gets its own message rather than the generic one.
          this.submitState.fail(error, {
            form: this.form,
            defaultMessage: 'errors.generic',
            statusMessages: { 400: 'notifications.edit.error.missing' },
          });
        },
      });
  }

  /**
   * Only keys the operator actually filled are sent. Every rule is `sometimes`,
   * so an omitted key is left untouched server-side — which is exactly how
   * `topic_id` survives an edit it is not offered in.
   */
  private toPayload(): UpdateNotificationPayload {
    const value = this.form.getRawValue();
    const payload: UpdateNotificationPayload = {};

    if (value.type) {
      payload.type = value.type;
    }
    if (value.channel) {
      payload.channel = value.channel;
    }
    if (value.status) {
      payload.status = value.status;
    }

    if (this.form.controls.data.dirty) {
      const originalData = this.originalData();
      if (value.data && Object.keys(value.data).length > 0) {
        payload.data = value.data;
      } else if (originalData && Object.keys(originalData).length > 0) {
        // The API accepts an empty collection as an explicit clear. Omission keeps the stored data.
        payload.data = [];
      }
    }

    const translations: NonNullable<UpdateNotificationPayload['translations']> = {};
    for (const locale of this.locales) {
      const entry = value.translations[locale as NotificationLocale];
      // `translations.*.title` and `.message` are both `required` **within** an
      // entry, so a half-filled locale is never submitted.
      if (entry.title.trim() && entry.message.trim()) {
        translations[locale] = { title: entry.title.trim(), message: entry.message.trim() };
      }
    }
    if (Object.keys(translations).length > 0) {
      payload.translations = translations;
    }

    return payload;
  }

  private load(id: number): void {
    this.status.set('loading');

    this.api
      .showForEdit(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (record) => {
          if (!record) {
            this.status.set('not-found');
            return;
          }

          this.recordTitle.set(record.title || `#${record.id}`);
          this.originalData.set(record.data);
          this.replacingData.set(false);
          const data = record.data;
          this.form.patchValue(
            {
              type: (record.type?.value as NotificationType | undefined) ?? null,
              channel: record.channel as NotificationChannel,
              status: record.status as NotificationStatus,
              data: Array.isArray(data) && data.length === 0 ? null : (data ?? null),
            },
            { emitEvent: false },
          );

          // The resource can carry locales the platform does not ship a form
          // for; those rows are left alone rather than dropped into the wrong
          // control.
          for (const row of record.translations ?? []) {
            if (!this.locales.includes(row.locale as NotificationLocale)) {
              continue;
            }
            this.form.controls.translations.controls[row.locale as NotificationLocale].patchValue(
              { title: row.title ?? '', message: row.message ?? '' },
              { emitEvent: false },
            );
          }

          this.form.markAsPristine();
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404 || error.statusCode === 400) {
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }
}
