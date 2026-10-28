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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { InventoryBalance } from '@domain/models/inventory-balance.model';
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
import { INVENTORY_PERMISSIONS } from '../../inventory.permissions';
import {
  INVENTORY_BALANCE_FILTER_SPEC,
  INVENTORY_BALANCE_PAGE_SIZE,
  INVENTORY_BALANCE_PAGE_SIZE_OPTIONS,
  InventoryBalanceFilters,
  InventoryBalanceListQuery,
} from '../../models/inventory-balance-filters.model';
import { InventoryApiService } from '../../services/inventory-api.service';
import {
  inventoryBalanceColumns,
  inventoryBalanceFilters,
  inventoryBalanceStatusLabels,
  inventoryBalanceStatusVariant,
} from '../inventory-balance-list-view';

/**
 * Cross-tenant, read-only stock-balance oversight. The admin route file
 * exposes a single `GET /inventory/balances` endpoint — no show, no create,
 * no mutation, no export — so there is no create button, no row action menu,
 * and no detail link anywhere on this screen.
 *
 * `InventoryBalanceResource` eager-loads nothing; the owning-tenant column
 * resolves from the cached `TenantLookup`. Nothing is sortable and the
 * controller reads only `perPage` (camelCase) for page size.
 *
 * `InventoryBalanceFilter::search()` matches location code/name and tenant
 * name/code; the controller now whitelists it (INV2-OPEN-2 resolved), so the
 * filter bar's default search box is left enabled.
 *
 * Doubles as the embedded related-list for the tenant detail page via
 * `RELATED_LIST_SCOPE`.
 */
@Component({
  selector: 'app-inventory-balance-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './inventory-balance-list.component.html',
  styleUrl: './inventory-balance-list.component.scss',
})
export class InventoryBalanceListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(InventoryApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = INVENTORY_PERMISSIONS;
  readonly pageSizeOptions = INVENTORY_BALANCE_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = INVENTORY_BALANCE_PAGE_SIZE;

  private list!: ListPageController<InventoryBalance, InventoryBalanceFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<InventoryBalance, InventoryBalanceFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: InventoryBalanceListQuery) => this.api.listRecords(query),
        filters: INVENTORY_BALANCE_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() => inventoryBalanceStatusLabels(this.i18n));
  readonly columns = translatedComputed(() =>
    inventoryBalanceColumns(this.i18n, this.locale, this.tenantLookup),
  );

  /**
   * Filter controls whose key is fixed by an embedding detail page are
   * hidden: the parent scope is immutable, so offering a control that cannot
   * change it would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return inventoryBalanceFilters(this.i18n, {
      tenant: (query) => this.tenantsApi.listDropdown(query.search),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  tenantName(row: InventoryBalance): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  statusVariant = inventoryBalanceStatusVariant;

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
