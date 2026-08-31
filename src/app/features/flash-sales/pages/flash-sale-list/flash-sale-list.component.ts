import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Signal, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { FlashSale } from '@domain/models/flash-sale.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { EntitySelectQuery } from '@shared/components/entity-select/entity-select.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent, DataTableSort } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { FilterBarComponent, FilterBarQuery, FilterBarSort } from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { FLASH_SALE_PERMISSIONS } from '../../flash-sales.permissions';
import { FLASH_SALE_FILTER_SPEC, FlashSaleFilters } from '../../models/flash-sale-filters.model';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { FLASH_SALE_SORTABLE_COLUMNS, flashSaleColumns, flashSaleFilters, flashSaleSortDefinition, flashSaleStatusLabels } from '../flash-sale-list-view';

@Component({
  selector: 'app-flash-sale-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, TranslatePipe, MatButtonModule, DataTableCellDirective, DataTableComponent, EmptyStateComponent, EntityCardComponent, ErrorStateComponent, FilterBarComponent, HasPermissionDirective, LoadingBlockComponent, StatusChipComponent],
  templateUrl: './flash-sale-list.component.html',
  styleUrl: './flash-sale-list.component.scss',
})
export class FlashSaleListComponent {
  private readonly api = inject(FlashSalesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  readonly permissionsMap = FLASH_SALE_PERMISSIONS;
  private readonly list = new ListPageController<FlashSale, FlashSaleFilters>({ fetch: (query) => this.api.listRecords(query), filters: FLASH_SALE_FILTER_SPEC }, { route: this.route, router: this.router, destroyRef: this.destroyRef });
  get query() { return this.list.query; } get status() { return this.list.status; } get page() { return this.list.page; } get errorMessage() { return this.list.errorMessage; } get sortState() { return this.list.sortState; } get filterQuery(): Signal<FilterBarQuery> { return this.list.filterQuery; }
  readonly isFiltered = this.list.isFiltered;
  readonly columns = translatedComputed(() => flashSaleColumns(this.i18n));
  readonly filters = translatedComputed(() => flashSaleFilters(this.i18n, { tenant: (query: EntitySelectQuery) => this.tenantsApi.listDropdown(query.search) }));
  readonly sortDefinition = translatedComputed(() => flashSaleSortDefinition(this.i18n));
  readonly statusLabels = translatedComputed(() => flashSaleStatusLabels(this.i18n));
  readonly sortableColumns = FLASH_SALE_SORTABLE_COLUMNS;
  applyFilters(query: FilterBarQuery): void { this.list.applyFilters(query); }
  applyPage(event: { page: number; per_page: number }): void { this.list.applyPage(event); }
  applySort(sort: DataTableSort | FilterBarSort | null): void { this.list.applySort(sort); }
  clearFilters(): void { this.list.clearFilters(); }
  retry(): void { this.list.retry(); }
  detailLink(row: FlashSale): (string | number)[] { return ['/flash-sales', row.id]; }
  editLink(row: FlashSale): (string | number)[] { return ['/flash-sales', row.id, 'edit']; }
  tenantLabel(row: FlashSale): string { return row.tenant?.name ?? row.tenant?.code ?? `#${row.tenant_id}`; }
}
