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
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { Router } from '@angular/router';
import {
  JsonValueEditorComponent,
  type JsonObject,
} from '@cartjoin/dashboard-core/json-value-editor';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { NotificationType, NotificationTypeValues } from '@domain/enums/notification-type';
import {
  NotificationUserType,
  NotificationUserTypeValues,
} from '@domain/enums/notification-user-type';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { TenantAdminsApiService } from '@features/tenant-admins/services/tenant-admins-api.service';
import { UsersApiService } from '@features/users/services/users-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { clearApiErrors, fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import {
  notificationChannelLabels,
  notificationTypeLabels,
  notificationUserTypeLabels,
} from '../../notification-display.util';
import { NOTIFICATION_CHANNELS, NotificationChannel } from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import {
  NOTIFICATION_LOCALES,
  NotificationBroadcastFormValue,
  NotificationLocale,
  hasDeliverableCopy,
  isPartialTranslation,
  toSendNotificationPayload,
} from './notification-broadcast-payload';

const TITLE_MAX_LENGTH = 255;

/**
 * `POST /notifications/send-notification` — the broadcast composer.
 *
 * What the endpoint does **not** offer, and therefore what this screen must not
 * pretend to have: **no scheduling** (delivery is dispatched to the `default`
 * queue immediately by `SendNotificationJob`), **no attachments**, no dry run,
 * no preview and no recall. A send is final the moment it is accepted.
 *
 * Contract details that shape the form:
 *
 * - `user_type` is `required|integer|in:1,2,3,4`. It is sent on **every** call;
 *   `user_ids[]` narrows that audience to named members rather than replacing
 *   it. (The feature doc's "user_type XOR user_ids" wording is looser than the
 *   rules — omitting `user_type` is a 422, never a valid call.)
 * - `channels[]` is `nullable|array|min:1` with each entry
 *   `in:database,email,sms,fcm`. The controller defaults to `[database, fcm]`
 *   when the key is absent; the form ships that default **visibly checked** and
 *   always sends the array, so what the operator sees is what is requested.
 * - `title`/`message` are `nullable` because the controller can resolve them
 *   from `translations`. Neither source filled is a successful request that
 *   delivers blank copy, so `hasDeliverableCopy()` blocks it client-side.
 * - An audience that resolves to nobody answers **404** with
 *   `errors.user_type`; an unknown id inside `user_ids` answers 404 with
 *   `errors.user_id`. Both are rendered in-band next to the submit button —
 *   never as a not-found page, because the *composer* was found perfectly well.
 */
@Component({
  selector: 'app-notification-broadcast',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
    MatSelectModule,
    ActionButtonComponent,
    EntityCardComponent,
    EntitySelectComponent,
    JsonValueEditorComponent,
  ],
  templateUrl: './notification-broadcast.component.html',
  styleUrl: './notification-broadcast.component.scss',
})
export class NotificationBroadcastComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(NotificationsApiService);
  private readonly usersApi = inject(UsersApiService);
  private readonly adminsApi = inject(AdminsApiService);
  private readonly tenantAdminsApi = inject(TenantAdminsApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;

  readonly locales = NOTIFICATION_LOCALES;
  readonly language = this.i18n.language;
  readonly channels = NOTIFICATION_CHANNELS;
  readonly userTypes = NotificationUserTypeValues;
  readonly types = NotificationTypeValues;

  /** Chosen recipient ids in "specific" mode, in pick order. */
  readonly recipients = signal<readonly DropdownOption[]>([]);
  /** Populated from a 404 whose `errors` name the offending audience or id. */
  readonly audienceError = signal<string | null>(null);

  readonly form = this.fb.group({
    user_type: this.fb.control<NotificationUserType | null>(null, Validators.required),
    audience: this.fb.control<'all' | 'specific'>('all'),
    title: this.fb.control('', Validators.maxLength(TITLE_MAX_LENGTH)),
    message: this.fb.control(''),
    // The controller's own default, made visible rather than implicit.
    channels: this.fb.control<NotificationChannel[]>(['database', 'fcm']),
    type: this.fb.control<NotificationType | null>(null),
    data: this.fb.control<JsonObject | null>(null),
    translated: this.fb.control(false),
    translations: this.fb.group({
      en: this.fb.group({
        title: this.fb.control('', Validators.maxLength(TITLE_MAX_LENGTH)),
        message: this.fb.control(''),
      }),
      ar: this.fb.group({
        title: this.fb.control('', Validators.maxLength(TITLE_MAX_LENGTH)),
        message: this.fb.control(''),
      }),
    }),
  });

  readonly userTypeLabels = translatedComputed(() => notificationUserTypeLabels(this.i18n));
  readonly channelLabels = translatedComputed(() => notificationChannelLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => notificationTypeLabels(this.i18n));

  /** Mirrors `user_type` into a signal so the picker source is reactive. */
  readonly selectedUserType = signal<NotificationUserType | null>(null);
  readonly isSpecific = signal(false);

  /**
   * `VendorAdmin` is the one recipient kind with **no** `/list-dropdown` route
   * (`Modules/VendorAdmin/routes/admin-api.php` has none), so it gets a manual
   * id entry instead of a picker. Offering a searchable control backed by
   * nothing would be worse than admitting the gap. Recorded as an open question
   * in the feature doc.
   */
  readonly hasRecipientPicker = computed(
    () =>
      this.selectedUserType() !== null &&
      this.selectedUserType() !== NotificationUserType.VENDOR_ADMIN,
  );

  readonly recipientSource: EntitySelectSource = (query) => {
    switch (this.selectedUserType()) {
      case NotificationUserType.TENANT_ADMIN:
        return this.tenantAdminsApi.listDropdown(query.search, query.per_page, query.page);
      case NotificationUserType.ADMIN:
        return this.adminsApi.listDropdown(query.search, query.per_page, query.page);
      default:
        return this.usersApi.listDropdown(query.search, query.per_page, query.page);
    }
  };

  readonly manualRecipientId = this.fb.control<number | null>(null);
  readonly recipientPick = this.fb.control<number | null>(null);

  constructor() {
    this.form.controls.user_type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.selectedUserType.set(value);
        // Ids are scoped to a recipient model; keeping them after a kind change
        // would send customer ids to the tenant-admin resolver and 404.
        this.recipients.set([]);
        this.recipientPick.setValue(null, { emitEvent: false });
        this.audienceError.set(null);
      });

    this.form.controls.audience.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.isSpecific.set(value === 'specific'));
  }

  hasUnsavedChanges(): boolean {
    return (this.form.dirty || this.recipients().length > 0) && !this.busy();
  }

  channelLabel(channel: NotificationChannel): string {
    return this.channelLabels()[channel] ?? channel;
  }

  userTypeLabel(value: NotificationUserType): string {
    return this.userTypeLabels()[value] ?? String(value);
  }

  typeLabel(value: NotificationType): string {
    return this.typeLabels()[value] ?? String(value);
  }

  isChannelSelected(channel: NotificationChannel): boolean {
    return this.form.controls.channels.value.includes(channel);
  }

  toggleChannel(channel: NotificationChannel, checked: boolean): void {
    const current = this.form.controls.channels.value;
    const next = checked
      ? [...new Set([...current, channel])]
      : current.filter((value) => value !== channel);

    this.form.controls.channels.setValue(next);
    this.form.controls.channels.markAsDirty();
  }

  addPickedRecipient(option: DropdownOption | null): void {
    if (!option) {
      return;
    }

    this.appendRecipient(option);
    // Clear the picker so the next search starts empty rather than showing the
    // name that was just chipped.
    this.recipientPick.setValue(null);
  }

  addManualRecipient(): void {
    const id = this.manualRecipientId.value;
    if (id === null || !Number.isInteger(id) || id <= 0) {
      return;
    }

    this.appendRecipient({ id, name: `#${id}` });
    this.manualRecipientId.setValue(null);
  }

  removeRecipient(id: number): void {
    this.recipients.update((rows) => rows.filter((row) => row.id !== id));
  }

  recipientIds(): readonly number[] {
    return this.recipients().map((row) => row.id);
  }

  controlError(path: 'user_type' | 'title' | 'message' | 'data' | 'channels'): string | null {
    const control = this.form.get(path);
    if (!control) {
      return null;
    }

    return fieldError(control, {
      maxlength: path === 'title' ? 'notifications.broadcast.validation.titleLength' : undefined,
    });
  }

  translationError(locale: NotificationLocale): string | null {
    if (!this.form.controls.translated.value) {
      return null;
    }

    const entry = this.form.controls.translations.controls[locale].getRawValue();
    return isPartialTranslation(entry)
      ? 'notifications.broadcast.validation.translationPair'
      : null;
  }

  cancel(): void {
    void this.router.navigate(['/notifications']);
  }

  submit(): void {
    this.submitState.setFormError(null);
    this.audienceError.set(null);

    if (this.busy()) {
      return;
    }

    clearApiErrors(this.form);
    const value = this.form.getRawValue();

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    // `channels` is `min:1` server-side; catching it here keeps the operator
    // from losing a composed message to a round trip.
    if (value.channels.length === 0) {
      this.submitState.setFormError('notifications.broadcast.validation.channels');
      return;
    }

    if (value.audience === 'specific' && this.recipients().length === 0) {
      this.submitState.setFormError('notifications.broadcast.validation.recipients');
      return;
    }

    if (value.translated && this.locales.some((locale) => this.translationError(locale))) {
      this.submitState.setFormError('notifications.broadcast.validation.translationPair');
      return;
    }

    // Neither `title`/`message` nor a complete translation entry means a
    // successful request that delivers an empty notification.
    if (!hasDeliverableCopy(value)) {
      this.submitState.setFormError('notifications.broadcast.validation.copyRequired');
      return;
    }

    this.send(value);
  }

  private appendRecipient(option: DropdownOption): void {
    if (this.recipients().some((row) => row.id === option.id)) {
      return;
    }

    this.recipients.update((rows) => [...rows, option]);
    this.audienceError.set(null);
  }

  private send(value: NotificationBroadcastFormValue): void {
    if (!this.submitState.beginRequest()) {
      return;
    }

    this.api
      .send(toSendNotificationPayload(value, this.recipientIds()), formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.recipients.set([]);
          this.toast.success('notifications.broadcast.sent');
          // Leaving the composer is part of the contract: the send is queued
          // and irreversible, so nothing resubmittable stays on screen.
          // `recipients_count` in the reply is the same LIM-OPEN-1 figure as on
          // the resource, so it is deliberately not quoted back at the operator.
          void this.router.navigate(['/notifications']);
        },
        error: (error: ApiError) => {
          // A 404 here is **not** a missing page: it means the audience
          // resolved to nobody, or one of the supplied ids does not exist. It
          // is rendered in-band so the composed message is not lost.
          if (error.statusCode === 404) {
            this.submitState.finish();
            const unknownId = error.errors?.['user_id']?.[0];
            this.audienceError.set(
              unknownId
                ? this.i18n.instant('notifications.broadcast.error.unknownRecipient', {
                    id: unknownId,
                  })
                : this.i18n.instant('notifications.broadcast.error.noRecipients'),
            );
            return;
          }

          this.submitState.fail(error, {
            form: this.form,
            defaultMessage: 'errors.generic',
            statusMessages: {
              // The `InvalidArgumentException` arm: a `user_type` outside 1-4.
              400: 'notifications.broadcast.error.invalidAudience',
            },
          });
        },
      });
  }
}
