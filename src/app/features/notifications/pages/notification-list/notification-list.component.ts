import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { take } from 'rxjs';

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
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { NOTIFICATION_PERMISSIONS } from '../../notifications.permissions';
import {
  isResendable,
  notificationStatusLabels,
  notificationStatusVariant,
} from '../../notification-display.util';
import {
  NOTIFICATION_FILTER_SPEC,
  NOTIFICATION_PAGE_SIZE,
  NOTIFICATION_PAGE_SIZE_OPTIONS,
  NotificationFilters,
  NotificationListQuery,
} from '../../models/notification-filters.model';
import { AdminNotification, NotificationStatistics } from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { notificationColumns, notificationFilters } from '../notification-list-view';

/**
 * The platform notification inbox — `GET /notifications`.
 *
 * **This list is in-app messages only.** The controller merges
 * `['channel' => 'database']` over the request, so email/SMS/FCM deliveries of
 * the *same* message never appear as rows and no amount of filtering will
 * surface them. That is stated on the screen (`notifications.list.channelNote`)
 * rather than left for an operator to infer from an always-empty filter.
 *
 * Statistics ride on top as KPI cards from
 * `GET /notifications/statistics/overview` — a flat object, deliberately not a
 * table. It is loaded independently of the list so a statistics failure degrades
 * to unavailable values while the list remains usable.
 *
 * Also serves as the embedded related-list for a recipient's detail page via
 * `RELATED_LIST_SCOPE` (`userId`).
 */
@Component({
  selector: 'app-notification-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './notification-list.component.html',
  styleUrl: './notification-list.component.scss',
})
export class NotificationListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });

  private readonly api = inject(NotificationsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissions = NOTIFICATION_PERMISSIONS;
  readonly pageSizeOptions = NOTIFICATION_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = NOTIFICATION_PAGE_SIZE;

  /** `null` until the statistics call resolves; stays `null` when it fails. */
  readonly statistics = signal<NotificationStatistics | null>(null);
  readonly statisticsLoading = signal(true);
  /** Guards double submits on the per-row actions. */
  readonly busyRowId = signal<number | null>(null);
  /**
   * The **verbatim** 422 sentence a refused resend returns. It carries no
   * translation key and no `errors` map, so it is displayed exactly as sent and
   * never parsed.
   */
  readonly resendError = signal<string | null>(null);

  private list!: ListPageController<AdminNotification, NotificationFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<AdminNotification, NotificationFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: NotificationListQuery) => this.api.listRecords(query),
        filters: NOTIFICATION_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );

    this.loadStatistics();
  }

  get query() {
    return this.list.query;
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
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly statusLabels = translatedComputed(() => notificationStatusLabels(this.i18n));
  readonly columns = translatedComputed(() => notificationColumns(this.i18n, this.locale));

  /**
   * A filter whose key is pinned by an embedding detail page is hidden: the
   * parent scope is immutable, so the control would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return notificationFilters(this.i18n).filter((filter) => !(filter.key in scoped));
  });

  readonly statusVariant = notificationStatusVariant;
  readonly canResend = isResendable;

  readonly statCards = computed(() => {
    const stats = this.statistics();
    return [
      { key: 'total', label: 'notifications.stats.total', value: stats?.total, tone: 'neutral' },
      { key: 'sent', label: 'notifications.stats.sent', value: stats?.sent, tone: 'success' },
      {
        key: 'pending',
        label: 'notifications.stats.pending',
        value: stats?.pending,
        tone: 'warning',
      },
      { key: 'failed', label: 'notifications.stats.failed', value: stats?.failed, tone: 'danger' },
      { key: 'read', label: 'notifications.stats.read', value: stats?.read, tone: 'neutral' },
      { key: 'unread', label: 'notifications.stats.unread', value: stats?.unread, tone: 'warning' },
    ] as const;
  });

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
    this.loadStatistics();
  }

  /** Row destination for the shared table (the view action is not permission-gated here). */
  readonly rowLinkFor = (row: AdminNotification): (string | number)[] => this.detailLink(row);

  detailLink(row: AdminNotification): (string | number)[] {
    return ['/notifications', row.id];
  }

  editLink(row: AdminNotification): (string | number)[] {
    return ['/notifications', row.id, 'edit'];
  }

  isRead(row: AdminNotification): boolean {
    return row.read_at !== null && row.read_at !== undefined;
  }

  markAsRead(row: AdminNotification): void {
    if (this.busyRowId() !== null || this.isRead(row)) {
      return;
    }

    this.busyRowId.set(row.id);
    this.api
      .markAsRead(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyRowId.set(null);
          this.toast.success('notifications.actions.markedAsRead');
          this.list.reload();
        },
        error: (error: ApiError) => {
          this.busyRowId.set(null);
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }

  /**
   * Refused for any status other than `failed`/`pending`. The action is hidden
   * for the rest, but the server is still the authority — a 422 renders its raw
   * message in an inline banner instead of a toast, because the sentence can be
   * long and is worth keeping on screen.
   */
  resend(row: AdminNotification): void {
    if (this.busyRowId() !== null) {
      return;
    }

    this.resendError.set(null);
    this.busyRowId.set(row.id);

    this.api
      .resend(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyRowId.set(null);
          this.toast.success('notifications.actions.resent');
          this.list.reload();
        },
        error: (error: ApiError) => {
          this.busyRowId.set(null);
          if (error.statusCode === 422 && error.message) {
            this.resendError.set(error.message);
            return;
          }
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }

  confirmDelete(row: AdminNotification): void {
    if (this.busyRowId() !== null) {
      return;
    }

    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'notifications.delete.title',
          body: 'notifications.delete.body',
          bodyParams: { title: row.title || `#${row.id}` },
          confirmLabel: 'notifications.delete.action',
          cancelLabel: 'dialog.cancel',
          destructive: true,
        },
      })
      .afterClosed()
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed === true) {
          this.destroy(row);
        }
      });
  }

  private destroy(row: AdminNotification): void {
    this.busyRowId.set(row.id);

    this.api
      .destroyRecord(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyRowId.set(null);
          this.toast.success('notifications.actions.deleted');
          this.list.reload();
          this.loadStatistics();
        },
        error: (error: ApiError) => {
          this.busyRowId.set(null);
          // A missing id answers **400** here, not 404 — the controller
          // null-checks the service result rather than aborting. Both are
          // treated as "it is already gone" so the table refreshes instead of
          // reporting an error for a row that no longer exists.
          if (error.statusCode === 400 || error.statusCode === 404) {
            this.toast.info('notifications.actions.alreadyGone');
            this.list.reload();
            return;
          }
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }

  /**
   * Statistics are fetched separately from the list and failures are swallowed:
   * the KPI strip is supplementary, and losing it must not cost the operator the
   * table.
   */
  private loadStatistics(): void {
    this.statisticsLoading.set(true);
    this.api
      .statistics()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stats) => {
          this.statistics.set(stats ?? null);
          this.statisticsLoading.set(false);
        },
        error: () => {
          this.statistics.set(null);
          this.statisticsLoading.set(false);
        },
      });
  }
}
