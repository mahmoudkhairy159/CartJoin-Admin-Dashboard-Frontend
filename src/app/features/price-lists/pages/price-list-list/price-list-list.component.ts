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

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { PriceList } from '@domain/models/price-list.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { USER_GROUP_PERMISSIONS } from '@features/user-groups/user-groups.permissions';
import { UserGroupsApiService } from '@features/user-groups/services/user-groups-api.service';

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
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { PRICE_LIST_PERMISSIONS } from '../../price-lists.permissions';
import {
  PRICE_LIST_FILTER_SPEC,
  PRICE_LIST_PAGE_SIZE,
  PRICE_LIST_PAGE_SIZE_OPTIONS,
  PRICE_LIST_SORTABLE_COLUMNS,
  PriceListFilters,
  PriceListListQuery,
} from '../../models/price-list-filters.model';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import {
  booleanChipValue,
  priceListActiveLabels,
  priceListActiveVariant,
  priceListColumns,
  priceListCurrencyLabel,
  priceListFilters,
  priceListSortDefinition,
  priceListTenantName,
} from '../price-list-list-view';

/**
 * Cross-tenant price-list oversight. **Read-only by contract** — the admin
 * route file exposes index + show only, and `config/acl.php` declares no
 * create/update/destroy key — so there is no create button, no row mutation
 * menu and no export control (no `/export` route exists on this surface).
 *
 * PL-OPEN-1: `PriceListResource` emits `tenant_id` without a tenant object, so
 * the owning-tenant column resolves through the session-cached `TenantLookup`
 * (the Payments treatment) rather than reading an embedded name the way this
 * module's own user groups do.
 *
 * Doubles as the embedded related-list for a user-group detail page (and for a
 * tenant or currency detail page) via `RELATED_LIST_SCOPE`: the scope keys ride
 * every fetch as `fixedFilters` and their filter controls are hidden.
 */
@Component({
  selector: 'app-price-list-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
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
  templateUrl: './price-list-list.component.html',
  styleUrl: './price-list-list.component.scss',
})
export class PriceListListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(PriceListsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly currenciesApi = inject(CurrenciesApiService);
  private readonly userGroupsApi = inject(UserGroupsApiService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = PRICE_LIST_PERMISSIONS;
  readonly pageSizeOptions = PRICE_LIST_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = PRICE_LIST_PAGE_SIZE;
  readonly sortableColumns = PRICE_LIST_SORTABLE_COLUMNS;

  private list!: ListPageController<PriceList, PriceListFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<PriceList, PriceListFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: PriceListListQuery) => this.api.listRecords(query),
        filters: PRICE_LIST_FILTER_SPEC,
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
  get sortState() {
    return this.list.sortState;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly activeLabels = translatedComputed(() => priceListActiveLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => priceListSortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    priceListColumns(this.i18n, this.locale, this.tenantLookup),
  );

  /** The user-group picker calls `GET /user-groups`; without that key it would 403. */
  readonly canPickUserGroup = computed(() =>
    this.permissions.has(this.session.admin()?.role, USER_GROUP_PERMISSIONS.show),
  );

  /**
   * Controls whose key is fixed by an embedding detail page are hidden: the
   * parent scope is immutable, so the control would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return priceListFilters(this.i18n, {
      tenant: (query) => this.tenantsApi.listDropdown(query.search),
      currency: (query) => this.currenciesApi.listDropdown(query.search),
      userGroup: this.canPickUserGroup()
        ? (query) =>
            this.userGroupsApi.listOptions({ search: query.search, per_page: query.per_page })
        : undefined,
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  readonly chipValue = booleanChipValue;
  readonly activeVariant = priceListActiveVariant;

  tenantName(row: PriceList): string {
    return priceListTenantName(row, this.tenantLookup.nameFor(row.tenant_id));
  }

  /** Bare FK — no embedded group and no `user-group` entity destination yet. */
  userGroupLabel(row: PriceList): string {
    return row.user_group_id ? `#${row.user_group_id}` : this.emptyValue();
  }

  currencyLabel(row: PriceList): string {
    return priceListCurrencyLabel(row) || this.emptyValue();
  }

  itemsCount(row: PriceList): string {
    return row.items_count === undefined ? this.emptyValue() : String(row.items_count);
  }

  emptyValue(): string {
    return this.i18n.instant('priceLists.emptyValue');
  }

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  applySort(sort: DataTableSort | FilterBarSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  /** Row destination for the shared table (the view action is not permission-gated here). */
  readonly rowLinkFor = (row: PriceList): (string | number)[] => this.detailLink(row);

  detailLink(row: PriceList): (string | number)[] {
    return ['/price-lists', row.id];
  }
}
