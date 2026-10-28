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
import { Shipment } from '@domain/models/shipment.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';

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
import { SHIPMENT_PERMISSIONS } from '../../shipments.permissions';
import {
  SHIPMENT_FILTER_SPEC,
  SHIPMENT_PAGE_SIZE,
  SHIPMENT_PAGE_SIZE_OPTIONS,
  SHIPMENT_SORTABLE_COLUMNS,
  ShipmentFilters,
  ShipmentListQuery,
} from '../../models/shipment-filters.model';
import { ShipmentsApiService } from '../../services/shipments-api.service';
import { shipmentColumns, shipmentFilters, shipmentSortDefinition } from '../shipment-list-view';
import { shipmentStatusLabels, shipmentStatusVariant } from '../../shipment-display.util';

/**
 * Cross-tenant outbound-shipment oversight. **Read-only by contract** — the
 * admin route file exposes index + show only; create/update/append-event are
 * tenant/vendor-guard operations — so there is no create button, no row
 * mutation menu and no export control (no `/export` endpoint exists).
 *
 * `index` eager-loads `['tenant','shippingMethod','vendor','events']`
 * (SHIP-OPEN-2), so `tenant.name` is embedded on every row; the session-wide
 * `TenantLookup` only covers a `whenLoaded` elision, like Orders.
 *
 * The controller honours `sortBy`/`sortDirection` on `id`/`created_at`/
 * `updated_at` only (`BaseController`'s default allowlist), and `per_page`
 * explicitly (default 10). Only `search`/`status`/`tenantId` survive the
 * inherited `indexFilters()` whitelist — `orderId`/`vendorId`/`dateRange` are
 * implemented on `ShipmentFilter` but unreachable here (SHIP-OPEN-4).
 *
 * Doubles as the embedded related-list for a tenant detail page via
 * `RELATED_LIST_SCOPE` (the only viable fixed-scope key given the whitelist).
 */
@Component({
  selector: 'app-shipment-list',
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
  templateUrl: './shipment-list.component.html',
  styleUrl: './shipment-list.component.scss',
})
export class ShipmentListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(ShipmentsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = SHIPMENT_PERMISSIONS;
  readonly pageSizeOptions = SHIPMENT_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = SHIPMENT_PAGE_SIZE;
  readonly sortableColumns = SHIPMENT_SORTABLE_COLUMNS;

  private list!: ListPageController<Shipment, ShipmentFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<Shipment, ShipmentFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: ShipmentListQuery) => this.api.listRecords(query),
        filters: SHIPMENT_FILTER_SPEC,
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

  readonly statusLabels = translatedComputed(() => shipmentStatusLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => shipmentSortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    shipmentColumns(this.i18n, this.locale, this.tenantLookup),
  );

  /**
   * The filter control whose key is fixed by an embedding tenant detail page
   * is hidden: the parent scope is immutable, so offering a control that
   * cannot change it would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return shipmentFilters(this.i18n, {
      tenant: (query) => this.tenantsApi.listDropdown(query.search),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  statusVariant = shipmentStatusVariant;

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

  /** Whole-row destination for the shared data table; mirrors the row's View link. */
  readonly rowLinkFor = (row: Shipment): (string | number)[] => this.detailLink(row);

  detailLink(row: Shipment): (string | number)[] {
    return ['/shipments', row.id];
  }
}
