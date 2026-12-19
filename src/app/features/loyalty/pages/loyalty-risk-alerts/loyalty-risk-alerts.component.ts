import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { MatMenuModule } from '@angular/material/menu';
import { LoyaltyRiskAlertStatus } from '@domain/enums/loyalty-risk-alert-status';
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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { LoyaltyRiskAlert } from '@domain/models/loyalty.model';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { ListPageController } from '@shared/utils/list-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  loyaltyActorLabel,
  loyaltyEvidenceLabels,
  loyaltyRiskAlertSeverityLabel,
  loyaltyRiskAlertSeverityLabels,
  loyaltyRiskAlertSeverityVariant,
  loyaltyRiskAlertStatusLabel,
  loyaltyRiskAlertStatusLabels,
  loyaltyRiskAlertStatusVariant,
  loyaltyRiskAlertTypeLabel,
  loyaltyRiskAlertTypeLabels,
  loyaltyRiskAlertTypeVariant,
} from '../../loyalty-display.util';
import { LOYALTY_PERMISSIONS } from '../../loyalty.permissions';
import {
  LOYALTY_RISK_ALERT_FILTER_SPEC,
  LOYALTY_RISK_ALERT_PAGE_SIZE,
  LOYALTY_RISK_ALERT_PAGE_SIZE_OPTIONS,
  LoyaltyRiskAlertFilters,
  LoyaltyRiskAlertListQuery,
} from '../../models/loyalty-risk-alert-filters.model';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { loyaltyRiskAlertColumns, loyaltyRiskAlertFilters } from '../loyalty-risk-alert-list-view';

/**
 * `GET /loyalty/risk-alerts` — the cross-tenant monitoring queue, and the only
 * paginated endpoint on this surface.
 *
 * - **Monitoring only.** There is no resolve, dismiss, assign or note endpoint
 *   on the admin guard; alerts are mutated only implicitly, by a reconciliation
 *   run. So there is no row action menu and no bulk selection — the single
 *   "action" is opening the already-loaded row's detail panel.
 * - **No show route**, so `public_id` is not addressable and there is no `:id`
 *   route in this feature. The detail panel is rendered entirely from the row
 *   already in the table; it never refetches by id.
 * - **Two working filters** (tenant, status), both sent snake_case at the wire
 *   edge by `LoyaltyApiService`. The search box is switched off: the endpoint
 *   has no search clause, and sorting is fixed `latest()`.
 * - **No export**: the module's queued export pipeline hardcodes
 *   `requester_type => 'tenant_admin'` and is wired only to the tenant surface.
 * - **No 422 is possible** — there is no validation anywhere on this endpoint.
 *   A bad `tenant_id` or `status` returns **200 with zero rows**, which is why
 *   the empty state distinguishes "filtered to nothing" from "nothing at all"
 *   and echoes the active filter values back.
 */
@Component({
  selector: 'app-loyalty-risk-alerts',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    HasPermissionDirective,
    RelativeDateComponent,
    MatMenuModule,
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    ErrorStateComponent,
    FilterBarComponent,
    JsonViewerComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './loyalty-risk-alerts.component.html',
  styleUrl: './loyalty-risk-alerts.component.scss',
})
export class LoyaltyRiskAlertsComponent implements OnInit {
  private readonly api = inject(LoyaltyApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  readonly tenantLookup = inject(TenantLookup);

  readonly permissions = LOYALTY_PERMISSIONS;
  readonly quickStatuses = [LoyaltyRiskAlertStatus.OPEN, LoyaltyRiskAlertStatus.RESOLVED];
  toggleStatus(status: LoyaltyRiskAlertStatus): void {
    this.applyFilters({
      ...this.filterQuery(),
      status: this.query().status === status ? undefined : status,
    });
  }
  evidencePoint(
    row: LoyaltyRiskAlert,
    key: 'cached_balance' | 'ledger_sum' | 'difference',
  ): number | null {
    const value = row.evidence?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }
  pointLabel(value: number | null, signed = false): string {
    return value === null
      ? this.emptyValue()
      : new Intl.NumberFormat(this.i18n.language(), {
          signDisplay: signed ? 'exceptZero' : 'auto',
        }).format(value);
  }

  readonly pageSizeOptions = LOYALTY_RISK_ALERT_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = LOYALTY_RISK_ALERT_PAGE_SIZE;

  private list!: ListPageController<LoyaltyRiskAlert, LoyaltyRiskAlertFilters>;

  /**
   * The expanded row, held **by value**. There is no show endpoint, so a
   * "detail" can only ever be the row already on screen — holding an id and
   * refetching would be a request this API cannot serve.
   */
  readonly selected = signal<LoyaltyRiskAlert | null>(null);
  readonly triageBusy = signal(false);
  readonly triageFailed = signal(false);
  readonly triageStatuses = [
    LoyaltyRiskAlertStatus.INVESTIGATING,
    LoyaltyRiskAlertStatus.RESOLVED,
    LoyaltyRiskAlertStatus.DISMISSED,
  ];

  triage(alert: LoyaltyRiskAlert, status: LoyaltyRiskAlertStatus, reason: string): void {
    if (!alert.public_id || this.triageBusy() || reason.trim().length < 10 || reason.length > 255)
      return;
    this.triageBusy.set(true);
    this.triageFailed.set(false);
    this.api
      .updateRiskAlert(alert.public_id, status, reason.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.triageBusy.set(false);
          this.retry();
        },
        error: () => {
          this.triageBusy.set(false);
          this.triageFailed.set(true);
        },
      });
  }

  ngOnInit(): void {
    this.list = new ListPageController<LoyaltyRiskAlert, LoyaltyRiskAlertFilters>(
      {
        fetch: (query: LoyaltyRiskAlertListQuery) => {
          // Any list change invalidates the open panel: the row object it holds
          // belongs to the page being replaced.
          this.selected.set(null);
          return this.api.riskAlerts(query);
        },
        filters: LOYALTY_RISK_ALERT_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() => loyaltyRiskAlertStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => loyaltyRiskAlertTypeLabels(this.i18n));
  readonly severityLabels = translatedComputed(() => loyaltyRiskAlertSeverityLabels(this.i18n));
  readonly evidenceLabels = translatedComputed(() => loyaltyEvidenceLabels(this.i18n));

  readonly columns = translatedComputed(() =>
    loyaltyRiskAlertColumns(this.i18n, this.locale, this.tenantLookup),
  );

  readonly filterDefinitions = translatedComputed(() =>
    loyaltyRiskAlertFilters(this.i18n, tenantPicker(this.tenantsApi)),
  );

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  /**
   * The active filters, spelled out for the filtered-empty state. A bad value
   * is a 200 with no rows here, so showing exactly what was asked for is the
   * only way an operator can tell a typo from a genuinely clean queue.
   */
  readonly activeFilterSummary = computed<string>(() => {
    const query = this.query();
    const parts: string[] = [];

    if (query.tenantId !== undefined) {
      parts.push(
        `${this.i18n.instant('loyalty.riskAlerts.filters.tenant')}: ${
          this.tenantLookup.nameFor(query.tenantId) ?? `#${query.tenantId}`
        }`,
      );
    }
    if (query.status !== undefined) {
      parts.push(
        `${this.i18n.instant('loyalty.riskAlerts.filters.status')}: ${loyaltyRiskAlertStatusLabel(
          query.status,
          this.statusLabels(),
          this.emptyValue(),
        )}`,
      );
    }

    return parts.join(' · ');
  });

  /** Attached `tenant_name` first, cached lookup second; `null` hands the
   * link the muted `#id` fallback. */
  tenantLabel(row: LoyaltyRiskAlert): string | null {
    return row.tenant_name ?? this.tenantLookup.nameFor(row.tenant_id) ?? null;
  }

  reference(row: LoyaltyRiskAlert): string {
    return row.public_id ?? `#${row.id}`;
  }

  accountLabel(row: LoyaltyRiskAlert): string {
    return row.loyalty_account_id ? `#${row.loyalty_account_id}` : this.emptyValue();
  }

  typeLabel(row: LoyaltyRiskAlert): string {
    return loyaltyRiskAlertTypeLabel(row.type, this.typeLabels(), this.emptyValue());
  }

  severityLabel(row: LoyaltyRiskAlert): string {
    return loyaltyRiskAlertSeverityLabel(row.severity, this.severityLabels(), this.emptyValue());
  }

  statusLabel(row: LoyaltyRiskAlert): string {
    return loyaltyRiskAlertStatusLabel(row.status, this.statusLabels(), this.emptyValue());
  }

  typeVariant = loyaltyRiskAlertTypeVariant;
  severityVariant = loyaltyRiskAlertSeverityVariant;
  statusVariant = loyaltyRiskAlertStatusVariant;

  dateTime(value: string | null | undefined): string {
    return value
      ? formatBackendUtcDateTime(value, this.locale, 'medium', this.emptyValue())
      : this.emptyValue();
  }

  /** FQCN → label; the raw `Modules\…\Admin` string must never reach the screen. */
  actorLabel(type: string | null | undefined, id: number | null | undefined): string {
    const label = loyaltyActorLabel(type, this.i18n);
    if (!label) {
      return this.emptyValue();
    }
    return id ? `${label} #${id}` : label;
  }

  emptyValue(): string {
    return this.i18n.instant('loyalty.emptyValue');
  }

  isSelected(row: LoyaltyRiskAlert): boolean {
    return this.selected()?.id === row.id;
  }

  /** Expand-in-place: toggles the panel from the loaded row, no request. */
  toggleDetails(row: LoyaltyRiskAlert): void {
    this.selected.set(this.isSelected(row) ? null : row);
  }

  closeDetails(): void {
    this.selected.set(null);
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
}
