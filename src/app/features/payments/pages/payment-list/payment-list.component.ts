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
import { Payment } from '@domain/models/payment.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';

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
import { PAYMENT_PERMISSIONS } from '../../payments.permissions';
import {
  PAYMENT_FILTER_SPEC,
  PAYMENT_PAGE_SIZE,
  PAYMENT_PAGE_SIZE_OPTIONS,
  PaymentFilters,
  PaymentListQuery,
} from '../../models/payment-filters.model';
import { PaymentsApiService } from '../../services/payments-api.service';
import {
  paymentColumns,
  paymentFilters,
  paymentIsInvoiceLevel,
  paymentOrderLabel,
  paymentProviderLabels,
  paymentStatusLabels,
  paymentStatusVariant,
} from '../payment-list-view';

/**
 * Cross-tenant payment oversight. **Read-only by contract** — the admin route
 * file exposes index + show only — so there is no create button, no row
 * mutation menu and no export control.
 *
 * One deliberate difference versus Orders: `Admin\PaymentController::index`
 * reads `per_page` explicitly, so the page-size selector is honest here. Sort
 * controls remain absent — the repository path never reads sort params.
 *
 * Doubles as the embedded related-list for tenant / order / currency detail
 * pages via `RELATED_LIST_SCOPE`.
 */
@Component({
  selector: 'app-payment-list',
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
  templateUrl: './payment-list.component.html',
  styleUrl: './payment-list.component.scss',
})
export class PaymentListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(PaymentsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = PAYMENT_PERMISSIONS;
  readonly pageSizeOptions = PAYMENT_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = PAYMENT_PAGE_SIZE;

  private list!: ListPageController<Payment, PaymentFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<Payment, PaymentFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: PaymentListQuery) => this.api.listRecords(query),
        filters: PAYMENT_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  readonly providerLabels = translatedComputed(() => paymentProviderLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    paymentColumns(this.i18n, this.locale, this.tenantLookup, this.currencyLookup),
  );

  providerLabel(provider: Payment['provider'] | null | undefined): string {
    return provider
      ? (this.providerLabels()[provider] ?? provider)
      : this.i18n.instant('payments.emptyValue');
  }

  /**
   * Filter controls whose key is fixed by an embedding detail page are hidden:
   * the parent scope is immutable, so offering a control that cannot change it
   * would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return paymentFilters(this.i18n, {
      tenant: tenantPicker(this.tenantsApi),
      currency: (query) =>
        this.currenciesApi.listDropdown(query.search, query.per_page, query.page),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  tenantName(row: Payment): string {
    return (
      row.tenant?.name?.trim() || this.tenantLookup.nameFor(row.tenant_id) || `#${row.tenant_id}`
    );
  }

  /**
   * `amount CODE` for every money cell — the code comes only from the
   * embedded currency (`currency:id,code,symbol`); without it the bare amount
   * renders, never a guessed code (brief item 6).
   */
  readonly money = withCurrencyCode;

  /**
   * 079-multi-vendor-checkout: `order_id` is nullable. A checkout-originated
   * payment charges the umbrella invoice, so it has no order to name or link —
   * the template renders `payments.invoiceLevel` for that branch instead of a
   * `#null` label pointing at `/orders/null`.
   */
  isInvoiceLevel = paymentIsInvoiceLevel;

  orderNumber(row: Payment): string {
    return paymentOrderLabel(row, this.i18n);
  }

  transactionId(row: Payment): string {
    return row.provider_transaction_id ?? this.i18n.instant('payments.emptyValue');
  }

  statusVariant = paymentStatusVariant;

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
  readonly rowLinkFor = (row: Payment): (string | number)[] => this.detailLink(row);

  detailLink(row: Payment): (string | number)[] {
    return ['/payments', row.id];
  }
}
