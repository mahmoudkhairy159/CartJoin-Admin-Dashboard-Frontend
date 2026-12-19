import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { CommissionAdjustment } from '@domain/models/commission.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
import { COMMISSION_PERMISSIONS } from '../../commissions.permissions';
import {
  COMMISSION_ADJUSTMENT_FILTER_SPEC,
  COMMISSION_ADJUSTMENT_PAGE_SIZE,
  COMMISSION_ADJUSTMENT_PAGE_SIZE_OPTIONS,
  CommissionAdjustmentFilters,
  CommissionAdjustmentListQuery,
} from '../../models/commission-filters.model';
import { CommissionsApiService } from '../../services/commissions-api.service';
import {
  adjustmentActorLabel,
  adjustmentAmountSign,
  adjustmentAmountVariant,
  commissionAdjustmentColumns,
  commissionAdjustmentFilters,
  commissionAdjustmentTypeLabels,
  commissionAdjustmentTypeVariant,
  truncateReason,
} from '../commission-adjustment-list-view';

/**
 * Cross-tenant manual-adjustment ledger. **Read + append only** — the module
 * exposes `index` and `store` and nothing else, so rows carry no edit or delete
 * action; a mistaken adjustment is neutralised by posting an equal-and-opposite
 * one, which the create form's confirm dialog says out loud.
 *
 * Unlike the commission ledger, `CommissionAdjustmentFilter` **does** implement
 * `search()` (matching `reason` plus the tenant's translated name and code), so
 * the toolbar search box is live here.
 */
@Component({
  selector: 'app-commission-adjustment-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './commission-adjustment-list.component.html',
  styleUrl: './commission-adjustment-list.component.scss',
})
export class CommissionAdjustmentListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(CommissionsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);
  readonly vendorLookup = inject(VendorLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissions = COMMISSION_PERMISSIONS;
  readonly pageSizeOptions = COMMISSION_ADJUSTMENT_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = COMMISSION_ADJUSTMENT_PAGE_SIZE;

  private list!: ListPageController<CommissionAdjustment, CommissionAdjustmentFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<CommissionAdjustment, CommissionAdjustmentFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: CommissionAdjustmentListQuery) => this.api.listAdjustments(query),
        filters: COMMISSION_ADJUSTMENT_FILTER_SPEC,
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

  readonly typeLabels = translatedComputed(() => commissionAdjustmentTypeLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    commissionAdjustmentColumns(
      this.i18n,
      this.locale,
      this.tenantLookup,
      this.currencyLookup,
      this.vendorLookup,
    ),
  );

  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return commissionAdjustmentFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
      vendor: (query) => this.vendorsApi.listDropdown(query.search, query.per_page, query.page),
      currency: (query) =>
        this.currenciesApi.listDropdown(query.search, query.per_page, query.page),
    }).filter((filter) => !(filter.key in scoped));
  });

  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  actorLabel(row: CommissionAdjustment): string {
    return adjustmentActorLabel(row, this.i18n);
  }

  reasonPreview(row: CommissionAdjustment): string {
    return row.reason ? truncateReason(row.reason) : this.i18n.instant('commissions.emptyValue');
  }

  amountSign = adjustmentAmountSign;
  amountVariant = adjustmentAmountVariant;
  typeVariant = commissionAdjustmentTypeVariant;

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

  createLink(): (string | number)[] {
    return ['/commission-adjustments', 'new'];
  }

  vendorBalanceEffect(row: CommissionAdjustment): string {
    const amount = row.amount.trim();
    const reversal =
      row.type === CommissionAdjustmentType.REFUND || row.type === CommissionAdjustmentType.RETURN;
    if (!reversal || !/[1-9]/.test(amount)) return amount;
    return amount.startsWith('-') ? amount.slice(1) : '-' + amount;
  }
}
