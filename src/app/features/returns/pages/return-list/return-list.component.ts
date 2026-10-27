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
import { ReturnRequest } from '@domain/models/return.model';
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
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { RETURN_PERMISSIONS } from '../../returns.permissions';
import {
  RETURN_FILTER_SPEC,
  RETURN_PAGE_SIZE,
  RETURN_PAGE_SIZE_OPTIONS,
  ReturnFilters,
  ReturnListQuery,
} from '../../models/return-filters.model';
import { ReturnsApiService } from '../../services/returns-api.service';
import {
  returnRefundMethodLabels,
  returnStatusLabels,
  returnStatusVariant,
} from '../../return-display.util';
import { returnColumns, returnFilters } from '../return-list-view';

/**
 * Cross-tenant return-request oversight. **Read-only by contract** — the
 * admin route file exposes index + show only; approve/reject/receive/
 * restock/refund are tenant-guard operations — so there is no create button,
 * no row mutation menu and no export control (no `/export` endpoint exists).
 *
 * `listGlobal()` eager-loads nothing (Constraint 1): a list row never carries
 * `items`/`shipments`/`status_history`. The controller reads `per_page`
 * explicitly (honest, clamped page-size selector) and nothing is sortable.
 *
 * Doubles as the embedded related-list for tenant / order / user detail pages
 * via `RELATED_LIST_SCOPE`.
 */
@Component({
  selector: 'app-return-list',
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
  templateUrl: './return-list.component.html',
  styleUrl: './return-list.component.scss',
})
export class ReturnListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(ReturnsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = RETURN_PERMISSIONS;
  readonly pageSizeOptions = RETURN_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = RETURN_PAGE_SIZE;

  private list!: ListPageController<ReturnRequest, ReturnFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<ReturnRequest, ReturnFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: ReturnListQuery) => this.api.listRecords(query),
        filters: RETURN_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() => returnStatusLabels(this.i18n));
  readonly refundMethodLabels = translatedComputed(() => returnRefundMethodLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    returnColumns(this.i18n, this.locale, this.tenantLookup),
  );

  /**
   * Filter controls whose key is fixed by an embedding detail page are
   * hidden: the parent scope is immutable, so offering a control that cannot
   * change it would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return returnFilters(this.i18n, {
      tenant: (query) => this.tenantsApi.listDropdown(query.search),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  tenantName(row: ReturnRequest): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  refundMethodLabel(row: ReturnRequest): string {
    if (row.refund_method === null || row.refund_method === undefined) {
      return this.i18n.instant('returns.emptyValue');
    }
    return this.refundMethodLabels()[row.refund_method] ?? String(row.refund_method);
  }

  statusVariant = returnStatusVariant;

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
  readonly rowLinkFor = (row: ReturnRequest): (string | number)[] => this.detailLink(row);

  detailLink(row: ReturnRequest): (string | number)[] {
    return ['/returns', row.id];
  }
}
