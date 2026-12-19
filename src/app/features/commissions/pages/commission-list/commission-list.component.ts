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
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Commission } from '@domain/models/commission.model';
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
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
import { COMMISSION_PERMISSIONS } from '../../commissions.permissions';
import {
  COMMISSION_FILTER_SPEC,
  COMMISSION_PAGE_SIZE,
  COMMISSION_PAGE_SIZE_OPTIONS,
  CommissionFilters,
  CommissionListQuery,
} from '../../models/commission-filters.model';
import { CommissionsApiService } from '../../services/commissions-api.service';
import {
  commissionColumns,
  commissionFilters,
  commissionResolutionSourceLabel,
  commissionStatusLabels,
  commissionStatusVariant,
} from '../commission-list-view';

/**
 * Cross-tenant commission ledger — **read-only by contract**. The module
 * exposes index + show only, so there is no create button, no row mutation menu
 * and no export control (there is no `/export` route on this surface at all).
 *
 * Two things differ from the Payments blueprint:
 *
 * 1. **No free-text search.** `commissions.md` records the commission ledger as
 *    having none, so the toolbar's search box is switched off rather than
 *    offering a control the screen does not send. (The backend filter class does
 *    implement `search()` — see the feature report; enabling it is a one-line
 *    change once product confirms.)
 * 2. **`meta`, not `pagination`.** Both ledgers here return the `meta` block
 *    (Constraint 1). `ApiClient` normalizes it centrally, so the pager works
 *    unchanged — the service spec pins that.
 *
 * Doubles as the embedded related-list for tenant / vendor / order / currency
 * detail pages via `RELATED_LIST_SCOPE`.
 */
@Component({
  selector: 'app-commission-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    RouterLink,
    TranslatePipe,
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
  templateUrl: './commission-list.component.html',
  styleUrl: './commission-list.component.scss',
})
export class CommissionListComponent implements OnInit {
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
  readonly pageSizeOptions = COMMISSION_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = COMMISSION_PAGE_SIZE;

  private list!: ListPageController<Commission, CommissionFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<Commission, CommissionFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: CommissionListQuery) => this.api.listRecords(query),
        filters: COMMISSION_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() => commissionStatusLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    commissionColumns(
      this.i18n,
      this.locale,
      this.tenantLookup,
      this.currencyLookup,
      this.vendorLookup,
    ),
  );

  /** A filter whose key is pinned by an embedding detail page is a dead input. */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return commissionFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
      vendor: (query) => this.vendorsApi.listDropdown(query.search, query.per_page, query.page),
      currency: (query) =>
        this.currenciesApi.listDropdown(query.search, query.per_page, query.page),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  /** `null` percentage = a fixed-rate rule. Never read `commission_type` (C9). */
  percentageLabel(row: Commission): string {
    return row.commission_percentage ?? this.i18n.instant('commissions.fixedRate');
  }

  resolutionSourceLabel(row: Commission): string {
    return commissionResolutionSourceLabel(row.resolution_source, this.i18n);
  }

  statusVariant = commissionStatusVariant;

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

  /** Row destination for the shared table (the view action is not permission-gated here). */
  readonly rowLinkFor = (row: Commission): (string | number)[] => this.detailLink(row);

  detailLink(row: Commission): (string | number)[] {
    return ['/commissions', row.id];
  }
}
