import { WebhookEventLabelPipe } from '../../webhook-event-label.pipe';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantWebhook } from '@domain/models/webhook.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';

import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { FilterBarQuery } from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  WebhookBlockDialogComponent,
  WebhookBlockDialogData,
} from '../../components/webhook-block-dialog/webhook-block-dialog.component';
import {
  WEBHOOK_FILTER_SPEC,
  WEBHOOK_PAGE_SIZE,
  WEBHOOK_PAGE_SIZE_OPTIONS,
  WebhookFilters,
  WebhookListQuery,
} from '../../models/webhook-filters.model';
import { WebhooksApiService } from '../../services/webhooks-api.service';
import { WEBHOOK_PERMISSIONS } from '../../webhooks.permissions';
import { WebhookState } from '../../webhook-display.util';
import {
  webhookColumns,
  webhookFilters,
  webhookStateLabels,
  webhookStateVariant,
  webhookStates,
} from '../webhook-list-view';

/**
 * Cross-tenant register of outbound webhooks — `GET /webhooks`.
 *
 * **There is no single-webhook show endpoint**, so there is no detail route and
 * no row link to one. A row's only navigations are its owning tenant and its
 * own delivery queue (`/webhooks/deliveries?tenantWebhookId=…`); its only
 * writes are the platform kill-switch pair.
 *
 * **There is no secret to reveal.** Neither resource serializes the signing
 * secret, and no rotate route exists on this guard — `secret_last_rotated_at`
 * is the whole story the API tells.
 *
 * The two "not delivering" states are shown as separate chips on purpose:
 * `is_blocked` is the platform kill-switch, `disabled_at` is the automatic
 * failure back-stop, and unblocking clears only the first.
 *
 * Like Payments and Refunds, the controller reads `per_page` explicitly and
 * nothing is sortable.
 */
@Component({
  selector: 'app-webhook-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    WebhookEventLabelPipe,
    ActionButtonComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatTooltipModule,
    HasPermissionDirective,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './webhook-list.component.html',
  styleUrl: './webhook-list.component.scss',
})
export class WebhookListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(WebhooksApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissions = WEBHOOK_PERMISSIONS;
  readonly pageSizeOptions = WEBHOOK_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = WEBHOOK_PAGE_SIZE;

  private list!: ListPageController<TenantWebhook, WebhookFilters>;

  readonly eventNames = signal<readonly string[]>([]);

  ngOnInit(): void {
    this.api
      .eventCatalog()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (catalog) => this.eventNames.set(catalog?.events.map((event) => event.name) ?? []),
        error: () => this.eventNames.set([]),
      });
    this.list = new ListPageController<TenantWebhook, WebhookFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: WebhookListQuery) => this.api.listRecords(query),
        filters: WEBHOOK_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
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

  readonly stateLabels = translatedComputed(() => webhookStateLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    webhookColumns(this.i18n, this.locale, this.tenantLookup),
  );

  /** A filter whose key is fixed by an embedding detail page is a dead input. */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return webhookFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
      events: this.eventNames(),
    }).filter((definition) => !(definition.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  tenantName(row: TenantWebhook): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  states = webhookStates;
  stateVariant = webhookStateVariant;

  stateLabel(state: WebhookState): string {
    return this.stateLabels()[state] ?? state;
  }

  /** Deliveries for one registration; the id rides the URL as a filter. */
  deliveriesLink(): string[] {
    return ['/webhooks', 'deliveries'];
  }

  deliveriesQueryParams(row: TenantWebhook): Record<string, string> {
    return { tenantWebhookId: String(row.id) };
  }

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
  }

  /**
   * Kill-switch on. A form dialog rather than a confirm, because the backend
   * requires a `reason` (max 500) and persists it as `block_reason`.
   */
  block(row: TenantWebhook): void {
    const data: WebhookBlockDialogData = {
      webhookId: row.id,
      url: row.url,
      tenantName: this.tenantName(row),
    };

    this.dialog
      .open<WebhookBlockDialogComponent, WebhookBlockDialogData, TenantWebhook | null>(
        WebhookBlockDialogComponent,
        { data, width: '520px' },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result) {
          // Refetch rather than patch the row in place: the block also flips
          // `is_active`, and the list is never cached.
          this.list.reload();
        }
      });
  }

  /**
   * Kill-switch off — `POST /unblock`, **no body**, so a confirm is enough.
   *
   * The copy has to be precise: unblocking clears only `blocked_at`,
   * `blocked_by_admin_id` and `block_reason`. It does **not** set `is_active`
   * back to 1 and does **not** clear `disabled_at`, so a webhook can come out
   * of this still not delivering.
   */
  unblock(row: TenantWebhook): void {
    const data: ConfirmDialogData = {
      title: 'webhooks.unblock.title',
      body: row.disabled_at ? 'webhooks.unblock.bodyAutoDisabled' : 'webhooks.unblock.body',
      bodyParams: { url: row.url, tenant: this.tenantName(row) },
      confirmLabel: 'webhooks.unblock.submit',
    };

    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data })
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        // `formWriteOptions()` only suppresses the interceptor's global 403
        // toast, so this screen owns the single failure message instead of
        // showing two. A 403 is still never a session error.
        switchMap(() => this.api.unblock(row.id, formWriteOptions())),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toast.success('webhooks.unblock.done');
          this.list.reload();
        },
        error: (error: ApiError) => {
          // 404 (unknown webhook) and 403 are surfaced and nothing else: neither
          // is a session error, so neither signs the operator out.
          this.toast.error(error.message || 'errors.generic');
        },
      });
  }
}
