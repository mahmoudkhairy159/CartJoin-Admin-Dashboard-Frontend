import { formatMoney } from '@shared/utils/money-format';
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
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Settlement } from '@domain/models/settlement.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';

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
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
import {
  SettlementDetailsDialogComponent,
  SettlementDetailsDialogData,
} from '../../components/settlement-details-dialog/settlement-details-dialog.component';
import {
  SETTLEMENT_FILTER_SPEC,
  SETTLEMENT_PAGE_SIZE,
  SETTLEMENT_PAGE_SIZE_OPTIONS,
  SettlementFilters,
  SettlementListQuery,
} from '../../models/settlement-filters.model';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { SETTLEMENT_PERMISSIONS } from '../../settlements.permissions';
import {
  settlementColumns,
  settlementFilters,
  settlementStatusIsKnown,
  settlementStatusLabels,
  settlementStatusText,
  settlementStatusVariant,
} from '../settlement-list-view';

/**
 * Cross-tenant settlement reconciliation.
 *
 * **Read-only by contract** — `Modules/SettlementPayout/routes/admin-api.php`
 * exposes `GET /settlements` and nothing else — so there is no create button,
 * no row mutation menu, no approve/dispute action and no export control
 * (statement exports are a tenant-surface job, settlements.md Constraint 6).
 *
 * There is also no show endpoint, so the row's "details" action opens a panel
 * built from the already-loaded row rather than navigating to a `:id` route
 * that would have nothing to fetch.
 *
 * Sorting is absent: `SettlementRepository::listAll()` orders by `period_end`
 * unconditionally. The page-size selector is honest — the controller reads
 * `per_page`.
 */
@Component({
  selector: 'app-settlement-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    MatButtonModule,
    MatTooltipModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './settlement-list.component.html',
  styleUrl: './settlement-list.component.scss',
})
export class SettlementListComponent implements OnInit {
  readonly formatMoney = formatMoney;
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(SettlementsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);
  private readonly dialog = inject(MatDialog);
  readonly tenantLookup = inject(TenantLookup);
  readonly vendorLookup = inject(VendorLookup);
  readonly currencyLookup = inject(CurrencyLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = SETTLEMENT_PERMISSIONS;
  readonly pageSizeOptions = SETTLEMENT_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = SETTLEMENT_PAGE_SIZE;

  private list!: ListPageController<Settlement, SettlementFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<Settlement, SettlementFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: SettlementListQuery) => this.api.listRecords(query),
        filters: SETTLEMENT_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() => settlementStatusLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    settlementColumns({
      i18n: this.i18n,
      locale: this.locale,
      tenantLookup: this.tenantLookup,
      currencyLookup: this.currencyLookup,
      vendorLookup: this.vendorLookup,
    }),
  );

  /**
   * A filter whose key is fixed by an embedding detail page is hidden: the
   * parent scope is immutable, so the control could not change it.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return settlementFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
      vendor: (query) => this.vendorsApi.listDropdown(query.search, query.per_page, query.page),
      currency: (query) =>
        this.currenciesApi.listDropdown(query.search, query.per_page, query.page),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  tenantName(row: Settlement): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  settlementNumber(row: Settlement): string {
    return row.settlement_number?.trim() || `#${row.id}`;
  }

  statusText(row: Settlement): string {
    return settlementStatusText(row, this.i18n);
  }

  statusIsKnown = settlementStatusIsKnown;
  statusVariant = settlementStatusVariant;

  /**
   * Opens the row's details panel. No request is made — there is no
   * `GET /settlements/{id}` — so the panel is fed the loaded row itself.
   */
  openDetails(row: Settlement): void {
    this.dialog.open<SettlementDetailsDialogComponent, SettlementDetailsDialogData>(
      SettlementDetailsDialogComponent,
      { data: { settlement: row }, width: '960px', maxWidth: '95vw', autoFocus: 'dialog' },
    );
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
