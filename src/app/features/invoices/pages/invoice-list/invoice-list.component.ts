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
import { Invoice } from '@domain/models/invoice.model';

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
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { INVOICE_PERMISSIONS } from '../../invoices.permissions';
import {
  INVOICE_FILTER_SPEC,
  INVOICE_PAGE_SIZE,
  INVOICE_PAGE_SIZE_OPTIONS,
  InvoiceFilters,
  InvoiceListQuery,
} from '../../models/invoice-filters.model';
import { InvoicesApiService } from '../../services/invoices-api.service';
import {
  invoiceSeriesLabels,
  invoiceStatusLabels,
  invoiceStatusVariant,
} from '../../invoice-display.util';
import { invoiceColumns, invoiceFilters } from '../invoice-list-view';

/**
 * Cross-tenant invoice oversight. **Read-only by contract** —
 * `Modules/Invoice/routes/admin-api.php` declares three GET routes and nothing
 * else; issuance, cancellation, credit notes, PDF download and export are all
 * tenant-guard operations. So there is no create button, no row mutation menu,
 * no export control and no PDF download.
 *
 * Like Payments and Refunds: the controller reads `per_page` explicitly
 * (`(int) $request->get('per_page', 15)`), so the page-size selector is honest,
 * and nothing is sortable (`filter()` + `latest()`).
 *
 * Doubles as an embedded related-list via `RELATED_LIST_SCOPE` — though note
 * that no *server* filter exists for the tenant, so only keys `InvoiceFilter`
 * implements can be scoped here.
 */
@Component({
  selector: 'app-invoice-list',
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
  templateUrl: './invoice-list.component.html',
  styleUrl: './invoice-list.component.scss',
})
export class InvoiceListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(InvoicesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = INVOICE_PERMISSIONS;
  readonly pageSizeOptions = INVOICE_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = INVOICE_PAGE_SIZE;

  private list!: ListPageController<Invoice, InvoiceFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<Invoice, InvoiceFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: InvoiceListQuery) => this.api.listRecords(query),
        filters: INVOICE_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() => invoiceStatusLabels(this.i18n));
  readonly seriesLabels = translatedComputed(() => invoiceSeriesLabels(this.i18n));
  /** Informational readiness only — the admin guard exposes no `/pdf` route. */
  readonly pdfLabels = translatedComputed<Record<number, string>>(() => ({
    1: this.i18n.instant('invoices.pdf.ready'),
    0: this.i18n.instant('invoices.pdf.pending'),
  }));
  readonly columns = translatedComputed(() =>
    invoiceColumns(this.i18n, this.locale, this.tenantLookup, this.currencyLookup),
  );

  /**
   * Filter controls whose key is fixed by an embedding detail page are hidden:
   * the parent scope is immutable, so offering a control that cannot change it
   * would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return invoiceFilters(this.i18n, (query) => this.tenantsApi.listDropdown(query.search)).filter(
      (filter) => !(filter.key in scoped),
    );
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  tenantName(row: Invoice): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  seriesLabel(row: Invoice): string {
    return this.seriesLabels()[row.series] ?? String(row.series ?? this.emptyValue());
  }

  /** Bare `user_id` — no buyer name is serialized on either surface (INV-OPEN-2). */
  customer(row: Invoice): string {
    return row.user_id === null ? this.emptyValue() : `#${row.user_id}`;
  }

  currencyName(row: Invoice): string {
    if (row.currency_id === null) {
      return this.emptyValue();
    }
    return this.currencyLookup.nameFor(row.currency_id) ?? `#${row.currency_id}`;
  }

  /**
   * `amount CODE` for the money cell — the code comes only from the payload's
   * eager-loaded `currency_code` (INV-OPEN-2); without it the bare amount
   * renders, never a guessed code (brief item 6).
   */
  readonly money = withCurrencyCode;

  emptyValue(): string {
    return this.i18n.instant('invoices.emptyValue');
  }

  statusVariant = invoiceStatusVariant;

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
  readonly rowLinkFor = (row: Invoice): (string | number)[] => this.detailLink(row);

  detailLink(row: Invoice): (string | number)[] {
    return ['/invoices', row.id];
  }
}
