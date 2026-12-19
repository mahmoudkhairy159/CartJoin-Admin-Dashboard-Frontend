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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { OrderListItem } from '@domain/models/order.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { UsersApiService } from '@features/users/services/users-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';

import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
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
import { ORDER_PERMISSIONS } from '../../orders.permissions';
import {
  ORDER_FILTER_SPEC,
  ORDER_PAGE_SIZE_OPTIONS,
  ORDER_SORTABLE_COLUMNS,
  OrderFilters,
  OrderListQuery,
} from '../../models/order-filters.model';
import { OrdersApiService } from '../../services/orders-api.service';
import {
  orderColumns,
  orderFilters,
  orderInvoiceLabel,
  orderPaymentStatusLabels,
  orderPaymentStatusVariant,
  orderShippingStatusLabels,
  orderShippingStatusVariant,
  orderStatusLabels,
  orderStatusVariant,
  orderVendorLabel,
} from '../order-list-view';

/**
 * Cross-tenant order oversight. **Read-only by contract** — the admin route
 * file exposes index + show only — so there is no create button, no row
 * mutation menu and no export control.
 *
 * Two deliberate omissions versus the CRUD list blueprint, both forced by
 * `Admin\OrderController::index` forwarding neither parameter:
 * no sort controls, and a fixed 15-row page size.
 *
 * Doubles as the embedded related-list for tenant / customer / vendor /
 * currency / coupon detail pages via `RELATED_LIST_SCOPE`.
 */
@Component({
  selector: 'app-order-list',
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
  templateUrl: './order-list.component.html',
  styleUrl: './order-list.component.scss',
})
export class OrderListComponent implements OnInit {
  readonly formatMoney = formatMoney;
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(OrdersApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly usersApi = inject(UsersApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = ORDER_PERMISSIONS;
  readonly pageSizeOptions = ORDER_PAGE_SIZE_OPTIONS;
  readonly sortableColumns = ORDER_SORTABLE_COLUMNS;

  private list!: ListPageController<OrderListItem, OrderFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<OrderListItem, OrderFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: OrderListQuery) => this.api.listRecords(query),
        filters: ORDER_FILTER_SPEC,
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
  get sortState() {
    return this.list.sortState;
  }

  readonly statusLabels = translatedComputed(() => orderStatusLabels(this.i18n));
  readonly paymentStatusLabels = translatedComputed(() => orderPaymentStatusLabels(this.i18n));
  readonly shippingStatusLabels = translatedComputed(() => orderShippingStatusLabels(this.i18n));
  readonly columns = translatedComputed(() => orderColumns(this.i18n, this.locale));

  /**
   * Filter controls whose key is fixed by an embedding detail page are hidden:
   * the parent scope is immutable, so offering a control that cannot change it
   * would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return orderFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
      user: (query) => this.usersApi.listDropdown(query.search, query.per_page, query.page),
      vendor: (query) => this.vendorsApi.listDropdown(query.search, query.per_page, query.page),
      currency: (query) =>
        this.currenciesApi.listDropdown(query.search, query.per_page, query.page),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  tenantName(row: OrderListItem): string {
    return row.tenant?.name?.trim() || `#${row.tenant_id}`;
  }

  customerName(row: OrderListItem): string {
    return (
      row.user?.name ?? (row.user_id ? `#${row.user_id}` : this.i18n.instant('orders.emptyValue'))
    );
  }

  /**
   * The umbrella invoice's human-readable number, falling back to `#id` and
   * then to the dash for a pre-invoice-module order. The column's `reference`
   * supplies the link; a null `invoice_id` degrades to plain text.
   */
  invoiceLabel(row: OrderListItem): string {
    return orderInvoiceLabel(row, this.i18n.instant('orders.emptyValue'));
  }

  /**
   * The vendor's name, falling back to `#id` and then to the
   * "tenant / platform-owned" label for a null `vendor_id`. The column's
   * `reference` supplies the link; a null id degrades to plain text.
   */
  vendorLabel(row: OrderListItem): string {
    return orderVendorLabel(row, this.i18n.instant('orders.detail.platformOwned'));
  }

  itemCount(row: OrderListItem): number | string {
    return row.item_quantity ?? this.i18n.instant('orders.emptyValue');
  }

  statusVariant = orderStatusVariant;
  paymentStatusVariant = orderPaymentStatusVariant;
  shippingStatusVariant = orderShippingStatusVariant;

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  applySort(sort: DataTableSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  /** Row destination for the shared table (the view action is not permission-gated here). */
  readonly rowLinkFor = (row: OrderListItem): (string | number)[] => this.detailLink(row);

  detailLink(row: OrderListItem): (string | number)[] {
    return ['/orders', row.id];
  }
}
