import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, take, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { EntityType } from '@shared/utils/entity-destinations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { NOTIFICATION_PERMISSIONS } from '../../notifications.permissions';
import {
  isBroadcast,
  isResendable,
  notificationChannelLabels,
  notificationStatusLabels,
  notificationStatusVariant,
  notificationTargetLabels,
  notificationTypeLabels,
  notificationTypeValue,
  notificationUserEntityType,
  notificationUserTypeLabels,
} from '../../notification-display.util';
import {
  AdminNotification,
  NotificationRecipientRow,
  NotificationTranslationRow,
} from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';

/**
 * `GET /notifications/{id}` — the record's Overview plus its embedded
 * collections. The show call eager-loads `user`, `topic`, `users` and
 * `users.user`, so every tab renders from **one** response: complete embedded
 * collections, never a partial API page pretending to paginate.
 *
 * The four writes all live here, each behind its own generated permission key:
 * edit (`notifications.update`), mark-as-read (`notifications.update`), resend
 * (`notifications.resend`) and delete (`notifications.destroy`).
 */
@Component({
  selector: 'app-notification-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    LocalDateTimePipe,
    StatusChipComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './notification-detail.component.html',
  styleUrl: './notification-detail.component.scss',
})
export class NotificationDetailComponent {
  private readonly api = inject(NotificationsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = NOTIFICATION_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<AdminNotification | null>(null);
  readonly busy = signal(false);
  /**
   * A refused resend answers **422 with the service's raw exception message**
   * and no `errors` map. It is held here and rendered verbatim — never parsed,
   * never mapped onto a control, never reworded.
   */
  readonly resendError = signal<string | null>(null);

  readonly statusLabels = translatedComputed(() => notificationStatusLabels(this.i18n));
  readonly channelLabels = translatedComputed(() => notificationChannelLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => notificationTypeLabels(this.i18n));
  readonly targetLabels = translatedComputed(() => notificationTargetLabels(this.i18n));
  readonly userTypeLabels = translatedComputed(() => notificationUserTypeLabels(this.i18n));

  readonly statusVariant = notificationStatusVariant;

  readonly recipients = computed<readonly NotificationRecipientRow[]>(
    () => this.record()?.users ?? [],
  );
  readonly translations = computed<readonly NotificationTranslationRow[]>(
    () => this.record()?.translations ?? [],
  );

  readonly translationColumns = translatedComputed<
    readonly DataTableColumn<NotificationTranslationRow>[]
  >(() => [
    { key: 'locale', header: this.i18n.instant('notifications.detail.translations.locale') },
    { key: 'title', header: this.i18n.instant('notifications.columns.title') },
    { key: 'message', header: this.i18n.instant('notifications.columns.message') },
  ]);

  readonly recipientColumns = translatedComputed<
    readonly DataTableColumn<NotificationRecipientRow>[]
  >(() => [
    { key: 'name', header: this.i18n.instant('notifications.detail.recipient') },
    { key: 'user_type', header: this.i18n.instant('notifications.columns.audience') },
    { key: 'status', header: this.i18n.instant('notifications.columns.status') },
    { key: 'read_at', header: this.i18n.instant('notifications.columns.readState') },
    { key: 'sent_at', header: this.i18n.instant('notifications.columns.sentAt') },
  ]);

  readonly isBroadcastRecord = computed(() => {
    const current = this.record();
    return current ? isBroadcast(current) : false;
  });

  readonly canResendRecord = computed(() => isResendable(this.record()?.status));
  readonly isRead = computed(() => Boolean(this.record()?.read_at));

  readonly title = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.title || `#${current.id}`;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) return '';
    return this.userTypeLabels()[current.user_type] ?? String(current.user_type);
  });

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => {
    const tabs: DetailTabDescriptor[] = [
      { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
      {
        id: 'translations',
        labelKey: 'notifications.detail.tabs.translations',
        icon: 'ri-translate-2',
        count: this.translations().length,
      },
    ];

    // Recipients only exist on a broadcast (`users` is emitted under
    // `when($this->is_broadcast && relationLoaded('users'))`), so a direct
    // notification gets no empty tab.
    if (this.isBroadcastRecord()) {
      tabs.push({
        id: 'recipients',
        labelKey: 'notifications.detail.tabs.recipients',
        icon: 'ri-group-line',
        count: this.recipients().length,
      });
    }

    return tabs;
  });

  constructor() {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.record.set(null);
            return EMPTY;
          }

          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.load(id)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  backToList(): void {
    void this.router.navigate(['/notifications']);
  }

  edit(): void {
    const current = this.record();
    if (current) {
      void this.router.navigate(['/notifications', current.id, 'edit']);
    }
  }

  typeLabel(record: AdminNotification): string {
    const value = notificationTypeValue(record);
    return value === null ? this.emptyValue() : (this.typeLabels()[value] ?? String(value));
  }

  channelLabel(record: AdminNotification): string {
    return this.channelLabels()[record.channel] ?? String(record.channel);
  }

  targetLabel(record: AdminNotification): string {
    if (record.target === null || record.target === undefined) {
      return this.emptyValue();
    }
    // `target_label` is a backend translation *key*, so it is never rendered;
    // the generated enum + our own copy is the display source.
    return this.targetLabels()[record.target] ?? String(record.target);
  }

  userTypeLabel(userType: number): string {
    return this.userTypeLabels()[userType] ?? String(userType);
  }

  recipientEntityType(row: NotificationRecipientRow): EntityType | null {
    return notificationUserEntityType(row.user_type);
  }

  recipientName(row: NotificationRecipientRow): string {
    return row.user?.name?.trim() || `#${row.id}`;
  }

  recipientStatusLabel(row: NotificationRecipientRow): string {
    return row.status ? (this.statusLabels()[row.status] ?? String(row.status)) : this.emptyValue();
  }

  ownerEntityType(record: AdminNotification): EntityType | null {
    return notificationUserEntityType(record.user_type);
  }

  emptyValue(): string {
    return this.i18n.instant('notifications.emptyValue');
  }

  markAsRead(): void {
    const current = this.record();
    if (!current || this.busy() || this.isRead()) {
      return;
    }

    this.busy.set(true);
    this.api
      .markAsRead(current.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.success('notifications.actions.markedAsRead');
          this.reload();
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }

  resend(): void {
    const current = this.record();
    if (!current || this.busy()) {
      return;
    }

    this.resendError.set(null);
    this.busy.set(true);

    this.api
      .resend(current.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.success('notifications.actions.resent');
          this.reload();
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          if (error.statusCode === 422 && error.message) {
            this.resendError.set(error.message);
            return;
          }
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }

  confirmDelete(): void {
    const current = this.record();
    if (!current || this.busy()) {
      return;
    }

    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'notifications.delete.title',
          body: 'notifications.delete.body',
          bodyParams: { title: current.title || `#${current.id}` },
          confirmLabel: 'notifications.delete.action',
          cancelLabel: 'dialog.cancel',
          destructive: true,
        },
      })
      .afterClosed()
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed === true) {
          this.destroy(current.id);
        }
      });
  }

  private destroy(id: number): void {
    this.busy.set(true);

    this.api
      .destroyRecord(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.success('notifications.actions.deleted');
          this.backToList();
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          // 400 — not 404 — is what a missing id returns from `destroy` here.
          // Both mean "it is gone", so both leave for the list.
          if (error.statusCode === 400 || error.statusCode === 404) {
            this.toast.info('notifications.actions.alreadyGone');
            this.backToList();
            return;
          }
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    return this.api.show(id).pipe(
      tap((record) => {
        if (!record) {
          this.status.set('not-found');
          this.record.set(null);
          this.refreshing.set(false);
          return;
        }
        this.record.set(record);
        this.status.set('ready');
        this.refreshing.set(false);
      }),
      catchError((error: ApiError) => {
        this.refreshing.set(false);
        // `show` is one of the few actions on this controller that answers a
        // real 404 (`not-found`); the sibling writes answer 400 instead. Both
        // render the not-found state, and neither ever logs anyone out.
        if (error.statusCode === 404 || error.statusCode === 400) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        if (!isRefresh) {
          this.status.set('error');
        }
        return of(undefined);
      }),
    );
  }
}
