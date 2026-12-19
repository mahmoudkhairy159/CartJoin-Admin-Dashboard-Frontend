import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import {
  notificationChannelLabels,
  notificationStatusLabels,
  notificationTypeLabels,
} from '../../notification-display.util';
import {
  NOTIFICATION_PAGE_SIZE,
  NOTIFICATION_PAGE_SIZE_OPTIONS,
} from '../../models/notification-filters.model';
import { MyNotification } from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { PollingNotificationTransport } from '../../services/notification-transport';

/**
 * `GET /me/notifications` — the signed-in operator's own inbox.
 *
 * **No permission gate.** The `/me/*` trio is absent from every `->only([...])`
 * in the controller constructor, so it is authenticated-only: an admin with no
 * notification permissions at all still reaches this page. Never guard this
 * route on `notifications.show`.
 *
 * The endpoint reads **only** `per_page` (`myIndex` hardcodes the recipient and
 * the channel and forwards no filters), so there is no filter bar and no search
 * box here — a control would have nothing to send. `ListPageController` is still
 * used, for URL paging, loading/error/empty states and out-of-range recovery.
 *
 * Its collection is the **`items[]`** shape (`Shared\NotificationCollection`),
 * unlike the platform list's `data[]`; `ApiClient` normalizes both.
 */
@Component({
  selector: 'app-notification-inbox',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    RouterLink,
    ActionButtonComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    JsonViewerComponent,
    LoadingBlockComponent,
    LocalDateTimePipe,
    PaginatorComponent,
  ],
  templateUrl: './notification-inbox.component.html',
  styleUrl: './notification-inbox.component.scss',
})
export class NotificationInboxComponent implements OnInit {
  private readonly api = inject(NotificationsApiService);
  private readonly transport = inject(PollingNotificationTransport);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  readonly pageSizeOptions = NOTIFICATION_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = NOTIFICATION_PAGE_SIZE;
  readonly busyId = signal<number | null>(null);
  readonly markingAll = signal(false);

  private list!: ListPageController<MyNotification>;

  ngOnInit(): void {
    this.list = new ListPageController<MyNotification>(
      {
        fetch: (query) =>
          this.api.listMine({
            page: query.page,
            per_page: query.per_page ?? NOTIFICATION_PAGE_SIZE,
          }),
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
  }

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }

  readonly typeLabels = translatedComputed(() => notificationTypeLabels(this.i18n));
  readonly channelLabels = translatedComputed(() => notificationChannelLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => notificationStatusLabels(this.i18n));

  readonly rows = computed<readonly MyNotification[]>(() => this.page()?.items ?? []);
  readonly hasUnread = computed(() => {
    const page = this.page();
    if (page && 'unread_count' in page && typeof page.unread_count === 'number') {
      return page.unread_count > 0;
    }
    return page?.items.some((row) => !row.is_read) ?? false;
  });

  typeLabel(row: MyNotification): string {
    return row.type === null || row.type === undefined
      ? this.emptyValue()
      : (this.typeLabels()[row.type] ?? String(row.type));
  }

  channelLabel(row: MyNotification): string {
    return this.channelLabels()[row.channel] ?? String(row.channel);
  }

  statusLabel(row: MyNotification): string {
    return this.statusLabels()[row.status] ?? String(row.status);
  }

  hasPayload(row: MyNotification): boolean {
    return Boolean(row.data) && Object.keys(row.data).length > 0;
  }

  emptyValue(): string {
    return this.i18n.instant('notifications.emptyValue');
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  retry(): void {
    this.list.retry();
  }

  actionUrl(row: MyNotification): string | null {
    const url = row.action_url;
    return url && /^\/(?!\/)[^\s\\]*$/.test(url) ? url : null;
  }

  dismiss(row: MyNotification): void {
    if (this.busyId() !== null || this.markingAll()) return;

    this.busyId.set(row.id);
    this.api
      .dismissMine(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.list.reload();
          this.transport.refresh();
        },
        error: (error: ApiError) => {
          this.busyId.set(null);
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }

  markAsRead(row: MyNotification): void {
    if (row.is_read || this.busyId() !== null || this.markingAll()) {
      return;
    }

    this.busyId.set(row.id);
    this.api
      .markMineAsRead(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.list.reload();
          // Keep the header bell in step without waiting for the next poll.
          this.transport.refresh();
        },
        error: (error: ApiError) => {
          this.busyId.set(null);
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }

  markAllAsRead(): void {
    if (this.markingAll() || this.busyId() !== null || !this.hasUnread()) {
      return;
    }

    this.markingAll.set(true);
    this.api
      .markAllMineAsRead()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.markingAll.set(false);
          this.toast.success('notifications.inbox.allMarkedAsRead');
          this.list.reload();
          this.transport.refresh();
        },
        error: (error: ApiError) => {
          this.markingAll.set(false);
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }
}
