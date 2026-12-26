import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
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
import { NotificationChannel } from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import {
  NotificationCampaignPreview,
  NotificationCampaignsApiService,
} from '../../services/notification-campaigns-api.service';
import {
  NOTIFICATION_LOCALES,
  NotificationBroadcastFormValue,
  NotificationLocale,
  hasDeliverableCopy,
  isPartialTranslation,
  toSendNotificationPayload,
} from './notification-broadcast-payload';

const TITLE_MAX_LENGTH = 255;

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
  ],
  templateUrl: './notification-broadcast.component.html',
  styleUrl: './notification-broadcast.component.scss',
})
export class NotificationBroadcastComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(NotificationsApiService);
  private readonly campaigns = inject(NotificationCampaignsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly requestKeys = new Map<string, string>();
  private readonly editingId = this.route.snapshot.paramMap.has('id')
    ? Number(this.route.snapshot.paramMap.get('id'))
    : null;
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
  readonly channels = ['database'] as const;
  readonly preview = signal<NotificationCampaignPreview | null>(null);
  readonly canBroadcastAll = computed(() => this.allowed('notifications.broadcast-all'));
  readonly canSave = computed(() => this.allowed('notification-campaigns.manage'));
  readonly canTest = computed(() => this.allowed('notification-campaigns.send'));
  readonly canSendNow = computed(
    () => this.editingId === null && this.allowed('notifications.send'),
  );
  readonly userTypes = NotificationUserTypeValues;
  readonly types = computed(() =>
    this.isSpecific()
      ? NotificationTypeValues
      : [
          NotificationType.SYSTEM_ANNOUNCEMENT,
          NotificationType.SYSTEM_UPDATE,
          NotificationType.NEW_POLICY_UPDATE,
        ],
  );
  readonly actionExample = computed(() =>
    this.selectedUserType() === NotificationUserType.CUSTOMER
      ? '/account/orders'
      : '/notifications',
  );

  /** Chosen recipient ids in "specific" mode, in pick order. */
  readonly recipients = signal<readonly DropdownOption[]>([]);
  /** Populated from a 404 whose `errors` name the offending audience or id. */
  readonly audienceError = signal<string | null>(null);

  readonly form = this.fb.group({
    user_type: this.fb.control<NotificationUserType | null>(null, Validators.required),
    audience: this.fb.control<'all' | 'specific'>('specific'),
    title: this.fb.control('', Validators.maxLength(TITLE_MAX_LENGTH)),
    message: this.fb.control(''),
    channels: this.fb.control<NotificationChannel[]>(['database']),
    type: this.fb.control<NotificationType | null>(null),
    actionUrl: this.fb.control(''),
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
  readonly isSpecific = signal(true);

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
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.preview.set(null));
    effect(() => {
      if (!this.canBroadcastAll() && this.form.controls.audience.value === 'all') {
        this.form.controls.audience.setValue('specific');
      }
    });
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
      .subscribe((value) => {
        this.isSpecific.set(value === 'specific');
        const type = this.form.controls.type.value;
        if (value === 'all' && type && !this.types().includes(type)) {
          this.form.controls.type.setValue(null);
        }
      });

    if (this.editingId !== null) {
      this.campaigns
        .show(this.editingId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (campaign) => {
            if (!campaign || campaign.status !== 'draft') {
              void this.router.navigate(['/notifications/campaigns']);
              return;
            }
            this.form.patchValue({
              user_type: campaign.user_type as NotificationUserType,
              audience: campaign.audience_mode === 'all' ? 'all' : 'specific',
              type: campaign.type as NotificationType,
              actionUrl: campaign.action_url ?? '',
              translated: true,
              translations: campaign.translations,
            });
            this.recipients.set((campaign.user_ids ?? []).map((id) => ({ id, name: '#' + id })));
            this.form.markAsPristine();
          },
          error: () => this.submitState.setFormError('errors.generic'),
        });
    }
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.busy();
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
    this.form.markAsDirty();
    this.preview.set(null);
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

  submit(operation: 'send' | 'preview' | 'test' | 'save' = 'send'): void {
    this.submitState.setFormError(null);
    this.audienceError.set(null);

    const allowed =
      operation === 'send'
        ? this.canSendNow()
        : operation === 'test'
          ? this.canTest()
          : this.canSave();
    if (this.busy() || !allowed) {
      return;
    }

    clearApiErrors(this.form);
    const source = this.form.getRawValue();
    const value: NotificationBroadcastFormValue = {
      ...source,
      data: source.actionUrl ? { url: source.actionUrl } : null,
    };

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

    if (value.audience === 'all' && !value.type) {
      this.submitState.setFormError('notifications.campaign.operationalType');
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

    this.perform(operation, value);
  }

  private appendRecipient(option: DropdownOption): void {
    if (this.recipients().some((row) => row.id === option.id)) {
      return;
    }

    this.recipients.update((rows) => [...rows, option]);
    this.form.markAsDirty();
    this.preview.set(null);
    this.audienceError.set(null);
  }

  private allowed(permission: PermissionKey): boolean {
    return this.permissions.hasAny(this.session.admin()?.role ?? null, permission);
  }

  private perform(
    operation: 'send' | 'preview' | 'test' | 'save',
    value: NotificationBroadcastFormValue,
  ): void {
    if (!this.submitState.beginRequest()) {
      return;
    }

    const payload = toSendNotificationPayload(
      value,
      [...this.recipientIds()].sort((a, b) => a - b),
    );
    const request = JSON.stringify([operation, payload]);
    let requestKey = this.requestKeys.get(request);
    if (!requestKey && (operation === 'send' || operation === 'save')) {
      requestKey = crypto.randomUUID();
      this.requestKeys.set(request, requestKey);
    }
    const stream =
      operation === 'preview'
        ? this.campaigns.preview(payload)
        : operation === 'test'
          ? this.campaigns.test(payload)
          : operation === 'save'
            ? this.campaigns.save(payload, requestKey!, this.editingId)
            : this.api.send(payload, {
                ...formWriteOptions(),
                headers: { 'Idempotency-Key': requestKey! },
              });
    stream.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        this.submitState.finish();
        if (operation === 'preview') {
          const source = this.form.getRawValue();
          const current = toSendNotificationPayload(
            { ...source, data: source.actionUrl ? { url: source.actionUrl } : null },
            [...this.recipientIds()].sort((a, b) => a - b),
          );
          if (request === JSON.stringify([operation, current])) {
            this.preview.set((result as NotificationCampaignPreview | undefined) ?? null);
          }
          return;
        }
        if (operation === 'test') {
          this.toast.success('notifications.campaign.testQueued');
          return;
        }

        this.form.markAsPristine();
        this.recipients.set([]);
        this.toast.success(
          operation === 'save' ? 'notifications.campaign.saved' : 'notifications.campaign.queued',
        );
        const id = (result as { id?: number } | undefined)?.id;
        const canView = this.allowed('notification-campaigns.show');
        void this.router.navigate(
          id && canView ? ['/notifications/campaigns', id] : ['/notifications'],
        );
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.submitState.finish();
          this.audienceError.set(this.i18n.instant('notifications.broadcast.error.noRecipients'));
          return;
        }

        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }
}
