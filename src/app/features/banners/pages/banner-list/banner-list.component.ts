import { ChangeDetectionStrategy, Component, DestroyRef, Signal, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Banner } from '@domain/models/banner.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { EntitySelectQuery } from '@shared/components/entity-select/entity-select.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent, DataTableSort } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { FilterBarComponent, FilterBarQuery, FilterBarSort } from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { ListPageController } from '@shared/utils/list-page';
import { BANNER_PERMISSIONS } from '../../banners.permissions';
import { BANNER_FILTER_SPEC, BannerFilters } from '../../models/banner-filters.model';
import { BannersApiService } from '../../services/banners-api.service';
import { BANNER_SORTABLE_COLUMNS, bannerColumns, bannerFilters, bannerPlacementLabels, bannerSortDefinition, bannerStatusLabels } from '../banner-list-view';

@Component({
  selector: 'app-banner-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, MatButtonModule, MatMenuModule, ActionButtonComponent, HasPermissionDirective, DataTableCellDirective, DataTableComponent, EmptyStateComponent, EntityCardComponent, ErrorStateComponent, FilterBarComponent, LoadingBlockComponent, StatusChipComponent],
  templateUrl: './banner-list.component.html',
  styleUrl: './banner-list.component.scss',
})
export class BannerListComponent {
  private readonly api = inject(BannersApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly confirm = createConfirmAction();

  readonly permissionsMap = BANNER_PERMISSIONS;
  private readonly list = new ListPageController<Banner, BannerFilters>(
    { fetch: (query) => this.api.listRecords(query), filters: BANNER_FILTER_SPEC },
    { route: this.route, router: this.router, destroyRef: this.destroyRef },
  );

  get query() { return this.list.query; }
  get status() { return this.list.status; }
  get page() { return this.list.page; }
  get errorMessage() { return this.list.errorMessage; }
  get sortState() { return this.list.sortState; }
  get filterQuery(): Signal<FilterBarQuery> { return this.list.filterQuery; }
  readonly isFiltered = this.list.isFiltered;
  readonly columns = translatedComputed(() => bannerColumns(this.i18n));
  readonly filters = translatedComputed(() => bannerFilters(this.i18n, { tenant: (query: EntitySelectQuery) => this.tenantsApi.listDropdown(query.search) }));
  readonly sortDefinition = translatedComputed(() => bannerSortDefinition(this.i18n));
  readonly placementLabels = translatedComputed(() => bannerPlacementLabels(this.i18n));
  readonly statusLabels = translatedComputed(() => bannerStatusLabels(this.i18n));
  readonly emptyActionLabel = computed(() => this.permissions.has(this.session.admin()?.role, BANNER_PERMISSIONS.create) ? this.i18n.instant('banners.actions.create') : null);
  readonly sortableColumns = BANNER_SORTABLE_COLUMNS;

  applyFilters(query: FilterBarQuery): void { this.list.applyFilters(query); }
  applyPage(event: { page: number; per_page: number }): void { this.list.applyPage(event); }
  applySort(sort: DataTableSort | FilterBarSort | null): void { this.list.applySort(sort); }
  clearFilters(): void { this.list.clearFilters(); }
  retry(): void { this.list.retry(); }
  create(): void { void this.router.navigate(['/banners/new'], { queryParams: { tenantId: this.query().tenantId } }); }
  detailLink(row: Banner): (string | number)[] { return ['/banners', row.id]; }
  editLink(row: Banner): (string | number)[] { return ['/banners', row.id, 'edit']; }
  title(row: Banner): string { return row.translations?.find((t) => t.locale === this.i18n.language())?.title ?? row.translations?.[0]?.title ?? `#${row.id}`; }
  tenantLabel(row: Banner): string { return row.tenant?.name ?? row.tenant?.code ?? `#${row.tenant_id}`; }
  placementLabel(row: Banner): string { return this.placementLabels()[row.placement]; }
  confirmDelete(row: Banner): void {
    const data: ConfirmDialogData = { title: 'banners.delete.title', body: 'banners.delete.prompt', bodyParams: { name: this.title(row) }, confirmLabel: 'banners.actions.delete', destructive: true };
    this.confirm.run(data, () => this.api.destroy(row.id), { success: 'banners.delete.success', onSuccess: () => this.list.reload() });
  }
  toggle(row: Banner): void { this.api.toggleActive(row.id).subscribe(() => this.list.reload()); }
}
