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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Refund } from '@domain/models/refund.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';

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
import { withCurrencyCode } from '@shared/utils/money-format';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { REFUND_PERMISSIONS } from '../../refunds.permissions';
import {
  REFUND_FILTER_SPEC,
  REFUND_PAGE_SIZE,
  REFUND_PAGE_SIZE_OPTIONS,
  RefundFilters,
  RefundListQuery,
} from '../../models/refund-filters.model';
import { RefundsApiService } from '../../services/refunds-api.service';
import {
  refundDestinationLabels,
  refundStatusLabels,
  refundStatusVariant,
} from '../../refund-display.util';
import {
  refundColumns,
  refundCurrencyLabel,
  refundFilters,
  refundOrderLabel,
  refundTenantLabel,
} from '../refund-list-view';

/**
 * Cross-tenant refund oversight. **Read-only by contract** — the admin route
 * file exposes index + show only; refund create/settle/withdraw are
 * tenant-guard operations — so there is no create button, no row mutation
 * menu and no export control.
 *
 * Like Payments: the controller reads `per_page` explicitly (honest
 * page-size selector) and nothing is sortable.
 *
 * Doubles as the embedded related-list for tenant / order / payment detail
 * pages via `RELATED_LIST_SCOPE`.
 */
@Component({
  selector: 'app-refund-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './refund-list.component.html',
  styleUrl: './refund-list.component.scss',
})
export class RefundListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(RefundsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = REFUND_PERMISSIONS;
  readonly pageSizeOptions = REFUND_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = REFUND_PAGE_SIZE;

  private list!: ListPageController<Refund, RefundFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<Refund, RefundFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: RefundListQuery) => this.api.listRecords(query),
        filters: REFUND_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() => refundStatusLabels(this.i18n));
  readonly destinationLabels = translatedComputed(() => refundDestinationLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    refundColumns(this.i18n, this.locale, this.tenantLookup, this.currencyLookup),
  );

  /**
   * Filter controls whose key is fixed by an embedding detail page are hidden:
   * the parent scope is immutable, so offering a control that cannot change it
   * would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return refundFilters(this.i18n, {
      tenant: (query) => this.tenantsApi.listDropdown(query.search),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  /**
   * `listGlobal()` eager-loads `order:id,order_number`, so the cell renders the
   * real order number; `#<id>` is only the unloaded fallback.
   */
  orderLabel(row: Refund): string {
    return refundOrderLabel(row);
  }

  tenantName(row: Refund): string {
    return refundTenantLabel(row, (id) => this.tenantLookup.nameFor(id));
  }

  /**
   * `amount CODE` for the money cell — the code comes only from the embedded
   * currency (`currency:id,code,symbol`); without it the bare amount renders,
   * never a guessed code (brief item 6).
   */
  readonly money = withCurrencyCode;

  destinationLabel(row: Refund): string {
    return this.destinationLabels()[row.destination] ?? String(row.destination ?? '—');
  }

  /**
   * Prefers the code the list endpoint embeds (`currency:id,code,symbol`),
   * falling back to the cached dropdown name and then the raw id.
   */
  currencyLabel(row: Refund): string {
    return refundCurrencyLabel(row, this.currencyLookup);
  }

  reason(row: Refund): string {
    return row.reason ?? this.i18n.instant('refunds.emptyValue');
  }

  statusVariant = refundStatusVariant;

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

  /** Whole-row destination for the shared data table; mirrors the row's View link. */
  readonly rowLinkFor = (row: Refund): (string | number)[] => this.detailLink(row);

  detailLink(row: Refund): (string | number)[] {
    return ['/refunds', row.id];
  }
}
