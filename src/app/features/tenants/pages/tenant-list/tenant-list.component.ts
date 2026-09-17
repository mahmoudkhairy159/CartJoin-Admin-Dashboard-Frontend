import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  Signal,
  computed,
  inject,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { TenantListItem } from '@domain/models/tenant.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableColumn,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  ExportButtonApi,
  ExportButtonComponent,
} from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import {
  ImportDialogComponent,
  ImportDialogData,
} from '@shared/components/import-dialog/import-dialog.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { ListPageController } from '@shared/utils/list-page';
import { validateTenantImportFile } from '@shared/validators/tenant.validators';
import { TENANT_PERMISSIONS } from '../../tenants.permissions';
import { TENANT_FILTER_SPEC, TenantFilters } from '../../models/tenant-filters.model';
import { createTenantActions } from '../../tenant-actions';
import {
  buildTenantColumns,
  buildTenantFilterDefinitions,
  tenantTypeLabels,
} from './tenant-list-view';
import { TenantsApiService } from '../../services/tenants-api.service';
import { exportButtonApi, importDialogApi } from '@shared/utils/crud-adapters';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';

/** The tenants index has no sort parameter (A-001). */
const SORTABLE_COLUMNS: readonly string[] = [];

@Component({
  selector: 'app-tenant-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    MatSlideToggleModule,
    ActionButtonComponent,
    HasPermissionDirective,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    UserInfoComponent,
  ],
  templateUrl: './tenant-list.component.html',
  styleUrl: './tenant-list.component.scss',
})
export class TenantListComponent {
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly locale = inject(LOCALE_ID);
  private readonly actions = createTenantActions(this.tenantsApi, this.i18n);

  /** Parent scope when embedded as a related tab (vendor detail → Tenants). */
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly list = new ListPageController<TenantListItem, TenantFilters>({
    fixedFilters: this.relatedScope ?? undefined,
    fetch: (query) => this.tenantsApi.list(query),
    filters: TENANT_FILTER_SPEC,
  });

  readonly tenantsShowPermission = TENANT_PERMISSIONS.show;
  /** Whole-row destination; null when the admin lacks the show permission that gates View. */
  readonly rowLinkFor = (row: TenantListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.tenantsShowPermission)
      ? ['/tenants', row.id]
      : null;
  readonly tenantsCreatePermission = TENANT_PERMISSIONS.create;
  readonly tenantsUpdatePermission = TENANT_PERMISSIONS.update;
  readonly tenantsDestroyPermission = TENANT_PERMISSIONS.destroy;
  readonly tenantsExportPermission = TENANT_PERMISSIONS.export;
  readonly tenantsImportPermission = TENANT_PERMISSIONS.import;
  readonly sortableColumns = SORTABLE_COLUMNS;
  readonly togglingId = this.actions.togglingId;

  readonly exportApi: ExportButtonApi = exportButtonApi(this.tenantsApi, () => this.query());

  readonly importDialogData: ImportDialogData = {
    api: importDialogApi(this.tenantsApi),
    titleKey: 'tenants.import.title',
    overrideLabelKey: 'tenants.import.overrideLabel',
    fileValidator: validateTenantImportFile,
    templateKey: 'tenants',
  };

  readonly query = this.list.query;
  readonly status = this.list.status;
  readonly page = this.list.page;
  readonly errorMessage = this.list.errorMessage;
  readonly sortState = this.list.sortState;

  readonly filterQuery: Signal<FilterBarQuery> = this.list.filterQuery;
  readonly isFiltered = this.list.isFiltered;
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.tenantsCreatePermission)
      ? this.i18n.instant('tenants.actions.create')
      : null,
  );
  readonly activeLabels = this.actions.activeLabels;
  readonly typeLabels = translatedComputed(() => tenantTypeLabels(this.i18n));
  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() =>
    buildTenantFilterDefinitions(this.i18n, this.typeLabels()),
  );
  readonly columns = translatedComputed<readonly DataTableColumn<TenantListItem>[]>(() =>
    buildTenantColumns(this.i18n, this.locale, this.activeLabels()),
  );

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

  goToCreate(): void {
    void this.router.navigate(['/tenants/new']);
  }

  openImportDialog(): void {
    this.dialog.open<ImportDialogComponent, ImportDialogData, void>(ImportDialogComponent, {
      data: this.importDialogData,
    });
  }

  retry(): void {
    this.list.retry();
  }

  confirmDelete(tenant: TenantListItem): void {
    this.actions.confirmDelete(tenant, { onSuccess: () => this.list.reload() });
  }

  confirmToggleActive(tenant: TenantListItem, event: MouseEvent): void {
    this.actions.confirmToggleActive(tenant, event, { onSuccess: () => this.list.reload() });
  }
}
