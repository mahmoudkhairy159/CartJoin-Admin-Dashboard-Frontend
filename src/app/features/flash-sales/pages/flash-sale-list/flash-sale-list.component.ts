import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { FlashSale } from '@domain/models/flash-sale.model';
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
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { FLASH_SALE_PERMISSIONS } from '../../flash-sales.permissions';
import {
  FLASH_SALE_FILTER_SPEC,
  FLASH_SALE_SORTABLE_COLUMNS,
  FlashSaleFilters,
} from '../../models/flash-sale-filters.model';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import {
  flashSaleColumns,
  flashSaleFilters,
  flashSaleSortDefinition,
  flashSaleStatusVariant,
  flashSaleStatusLabels,
} from '../flash-sale-list-view';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';

/**
 * Flash-sale moderation list — index + show + edit only. There is no create
 * button and no delete action on this surface.
 */
@Component({
  selector: 'app-flash-sale-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    UserInfoComponent,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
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
  templateUrl: './flash-sale-list.component.html',
  styleUrl: './flash-sale-list.component.scss',
})
export class FlashSaleListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(FlashSalesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly tenantLookup = inject(TenantLookup);

  readonly permissionsMap = FLASH_SALE_PERMISSIONS;

  private list!: ListPageController<FlashSale, FlashSaleFilters>;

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

  readonly statusLabels = translatedComputed(() => flashSaleStatusLabels(this.i18n));
  readonly statusVariant = flashSaleStatusVariant;
  readonly sortDefinition = translatedComputed(() => flashSaleSortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    flashSaleColumns(this.i18n, this.locale, this.tenantLookup),
  );
  readonly filterDefinitions = translatedComputed(() =>
    flashSaleFilters(this.i18n, (query) => this.tenantsApi.listDropdown(query.search)),
  );

  ngOnInit(): void {
    this.list = new ListPageController<FlashSale, FlashSaleFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) => this.api.listRecords(query),
        filters: FLASH_SALE_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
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

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: FlashSale): (string | number)[] | null =>
    this.permissionService.has(this.session.admin()?.role, FLASH_SALE_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: FlashSale): (string | number)[] {
    return ['/flash-sales', row.id];
  }

  editLink(row: FlashSale): (string | number)[] {
    return ['/flash-sales', row.id, 'edit'];
  }

  readonly sortableColumns = FLASH_SALE_SORTABLE_COLUMNS;
}
