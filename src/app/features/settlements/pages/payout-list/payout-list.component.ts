import { formatMoney } from '@shared/utils/money-format';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { PayoutStatus } from '@domain/enums/payout-status';
import { Payout } from '@domain/models/payout.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';

import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  PayoutDetailsDialogComponent,
  PayoutDetailsDialogData,
  PayoutDetailsDialogResult,
} from '../../components/payout-details-dialog/payout-details-dialog.component';
import {
  PayoutHoldDialogComponent,
  PayoutHoldDialogData,
  PayoutHoldDialogResult,
} from '../../components/payout-hold-dialog/payout-hold-dialog.component';
import {
  PAYOUT_FILTER_SPEC,
  PAYOUT_PAGE_SIZE,
  PAYOUT_PAGE_SIZE_OPTIONS,
  PAYOUT_STALE_PROCESSING_HOURS,
  PayoutFilters,
  PayoutListQuery,
} from '../../models/payout-filters.model';
import { PayoutsApiService } from '../../services/payouts-api.service';
import { PAYOUT_PERMISSIONS } from '../../settlements.permissions';
import {
  payoutColumns,
  payoutFilters,
  payoutStatusIsKnown,
  payoutStatusLabels,
  payoutStatusText,
  payoutStatusVariant,
} from '../payout-list-view';

/**
 * Cross-tenant payout reconciliation — the only finance screen on this
 * dashboard that writes.
 *
 * Reads are gated by **`payouts.reconcile`** (the key the route actually
 * enforces; `payouts.show-all` is dead in the admin ACL), and both write
 * actions by `payouts.hold`.
 *
 * Three things this screen deliberately does not have: a detail route (no
 * `GET /payouts/{id}` exists — the eye opens a panel over the loaded row), an
 * approve/reject/dispute action (tenant surface only), and an export (no route).
 *
 * `staleProcessing` and `paidMissingEvidence` are reconciliation audit queries,
 * so they are toolbar presets rather than fields buried in the filter popover.
 */
@Component({
  selector: 'app-payout-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    TranslatePipe,
    MatButtonModule,
    MatTooltipModule,
    HasPermissionDirective,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLabelComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './payout-list.component.html',
  styleUrl: './payout-list.component.scss',
})
export class PayoutListComponent implements OnInit {
  readonly formatMoney = formatMoney;
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(PayoutsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly confirm = createConfirmAction();
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);
  readonly vendorLookup = inject(VendorLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = PAYOUT_PERMISSIONS;
  readonly holdPermission = PAYOUT_PERMISSIONS.hold;
  readonly pageSizeOptions = PAYOUT_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = PAYOUT_PAGE_SIZE;
  readonly staleProcessingHours = PAYOUT_STALE_PROCESSING_HOURS;

  private list!: ListPageController<Payout, PayoutFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<Payout, PayoutFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: PayoutListQuery) => this.api.listRecords(query),
        filters: PAYOUT_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() => payoutStatusLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    payoutColumns({
      i18n: this.i18n,
      locale: this.locale,
      tenantLookup: this.tenantLookup,
      currencyLookup: this.currencyLookup,
      vendorLookup: this.vendorLookup,
    }),
  );

  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return payoutFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
      vendor: (query) => this.vendorsApi.listDropdown(query.search, query.per_page, query.page),
      currency: (query) =>
        this.currenciesApi.listDropdown(query.search, query.per_page, query.page),
    }).filter((filter) => !(filter.key in scoped));
  });

  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  // --- Data-quality presets ------------------------------------------------

  readonly staleProcessingActive = computed(() => this.query().staleProcessing !== undefined);
  readonly paidMissingEvidenceActive = computed(
    () => this.query().paidMissingEvidence !== undefined,
  );
  /** Set programmatically from a row's details panel; shown as a clearable chip. */
  readonly settlementScope = computed(() => this.query().settlementId);
  /** A parent detail page's scope is immutable, so its chip carries no clear button. */
  readonly settlementScopeIsFixed = computed(
    () => this.relatedScope !== null && 'settlementId' in (this.relatedScope ?? {}),
  );

  /**
   * `PayoutFilter::staleProcessing($hours)` — payouts still `processing` after
   * N hours. Toggled, not typed: the threshold is an operational constant, and
   * a free-text hours box in a filter popover is where an audit query goes to
   * be forgotten.
   */
  toggleStaleProcessing(): void {
    this.list.updateQueryParams({
      staleProcessing: this.staleProcessingActive() ? null : this.staleProcessingHours,
      page: 1,
    });
  }

  /** `PayoutFilter::paidMissingEvidence()` — paid, but no transfer reference. */
  togglePaidMissingEvidence(): void {
    this.list.updateQueryParams({
      paidMissingEvidence: this.paidMissingEvidenceActive() ? null : 1,
      page: 1,
    });
  }

  clearSettlementScope(): void {
    this.list.updateQueryParams({ settlementId: null, page: 1 });
  }

  // --- Row rendering -------------------------------------------------------

  tenantName(row: Payout): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  payoutNumber(row: Payout): string {
    return row.payout_number?.trim() || `#${row.id}`;
  }

  /**
   * Currency CODE for the amount suffix — only the payload's eager-loaded
   * `currency_code`. The session dropdown's `nameFor()` returns a display
   * *name* ("Egyptian Pound"), not a code, so falling back to it would put a
   * name where codes belong; `null` hides the suffix instead.
   */
  currencyCode(row: Payout): string | null {
    return row.currency_code?.trim() || null;
  }

  statusText(row: Payout): string {
    return payoutStatusText(row, this.i18n);
  }

  statusIsKnown = payoutStatusIsKnown;
  statusVariant = payoutStatusVariant;

  canHold(row: Payout): boolean {
    return (
      row.status === PayoutStatus.PENDING ||
      row.status === PayoutStatus.PROCESSING ||
      row.status === PayoutStatus.OUTCOME_UNKNOWN ||
      (row.status === PayoutStatus.HELD && row.hold_origin === 'tenant')
    );
  }

  /** `release()` is legal only from `held`. */
  canRelease(row: Payout): boolean {
    return row.status === PayoutStatus.HELD;
  }

  // --- Actions -------------------------------------------------------------

  openDetails(row: Payout): void {
    this.dialog
      .open<PayoutDetailsDialogComponent, PayoutDetailsDialogData, PayoutDetailsDialogResult>(
        PayoutDetailsDialogComponent,
        { data: { payout: row }, width: '760px', maxWidth: '95vw', autoFocus: 'dialog' },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result?.kind === 'filter-settlement') {
          this.list.updateQueryParams({ settlementId: result.settlementId, page: 1 });
        }
      });
  }

  /**
   * Hold needs a reason (3–2000 chars), so it is a form dialog rather than a
   * confirm. The dialog is handed the resolved tenant and currency names
   * because the target is cross-tenant and unscoped — an operator must be able
   * to see whose payout is about to be paused.
   */
  openHold(row: Payout): void {
    this.dialog
      .open<PayoutHoldDialogComponent, PayoutHoldDialogData, PayoutHoldDialogResult>(
        PayoutHoldDialogComponent,
        {
          data: {
            payout: row,
            tenantName: this.tenantLookup.nameFor(row.tenant_id) ?? null,
            currencyName: row.currency_code ?? this.currencyLookup.nameFor(row.currency_id) ?? null,
          },
          width: '620px',
          maxWidth: '95vw',
          autoFocus: 'dialog',
        },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (!result) {
          return;
        }

        if (result.kind === 'held') {
          this.toast.success('payouts.hold.success');
          this.list.reload();
          return;
        }

        // 404 and 409 both mean the row was stale. Toast the server's own
        // message and refetch so the operator sees the real current status.
        this.reportStaleRow(result.error);
      });
  }

  /**
   * Release takes **no body**, so the shared confirm pipeline applies. The
   * confirmation names the tenant, the vendor, the payout number and the
   * amount: `releaseForAdmin()` resolves the payout with `findAny()` across
   * every tenant, so identity is the only guard against releasing the wrong
   * tenant's money.
   */
  confirmRelease(row: Payout): void {
    this.confirm.run(
      {
        title: 'payouts.release.title',
        body: 'payouts.release.body',
        bodyParams: {
          number: this.payoutNumber(row),
          tenant: this.tenantName(row),
          // The row now carries the vendor's name (list + hold/release load);
          // `#id` stays the fallback for a pre-refresh or deleted vendor.
          vendor: row.vendor_name ?? `#${row.vendor_id}`,
          amount: this.amountWithCurrency(row),
        },
        confirmLabel: 'payouts.actions.release',
      },
      () => this.api.release(row.id, { revision: row.updated_at }),
      {
        success: 'payouts.release.success',
        onSuccess: () => this.list.reload(),
        onError: (error) => this.reportStaleRow(error),
      },
    );
  }

  /** DECIMAL string + currency name — concatenated, never arithmetic. */
  amountWithCurrency(row: Payout): string {
    const currency = this.currencyLookup.nameFor(row.currency_id);
    return currency ? `${formatMoney(row.amount)} ${currency}` : formatMoney(row.amount);
  }

  /**
   * `InvalidPayoutTransitionException` renders as **409** and an unknown payout
   * as **404**. Both are "your row is out of date", never a session error: the
   * server message is toasted and the list refetched so the row's status
   * corrects itself. Returning `true` tells `createConfirmAction` the error is
   * handled and suppresses its own duplicate toast.
   */
  private reportStaleRow(error: ApiError): boolean {
    if (error.statusCode !== 409 && error.statusCode !== 404) {
      return false;
    }

    this.toast.error(
      error.message ||
        (error.statusCode === 409 ? 'payouts.errors.conflict' : 'payouts.errors.notFound'),
    );
    this.list.reload();
    return true;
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
