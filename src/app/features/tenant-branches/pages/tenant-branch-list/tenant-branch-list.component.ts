import {
  ChangeDetectionStrategy,
  Component,
  Signal,
  computed,
  inject,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { TenantBranchListItem } from '@domain/models/tenant-branch.model';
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
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { ListPageController } from '@shared/utils/list-page';
import { validateTenantBranchImportFile } from '@shared/validators/tenant.validators';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { TENANT_BRANCH_PERMISSIONS } from '../../tenant-branches.permissions';
import {
  TENANT_BRANCH_FILTER_SPEC,
  TenantBranchFilters,
} from '../../models/tenant-branch-filters.model';
import { createTenantBranchActions } from '../../tenant-branch-actions';
import {
  buildTenantBranchColumns,
  buildTenantBranchFilterDefinitions,
} from './tenant-branch-list-view';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';

/** The branch index has no sort parameter (A-001). */
const SORTABLE_COLUMNS: readonly string[] = [];

@Component({
  selector: 'app-tenant-branch-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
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
    UserInfoComponent,
  ],
  templateUrl: './tenant-branch-list.component.html',
  styleUrl: './tenant-branch-list.component.scss',
})
export class TenantBranchListComponent {
  private readonly branchesApi = inject(TenantBranchesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly actions = createTenantBranchActions(this.branchesApi, this.i18n);

  private readonly list = new ListPageController<TenantBranchListItem, TenantBranchFilters>({
    fetch: (query) => this.branchesApi.list(query),
    filters: TENANT_BRANCH_FILTER_SPEC,
  });

  readonly branchesShowPermission = TENANT_BRANCH_PERMISSIONS.show;
  readonly branchesCreatePermission = TENANT_BRANCH_PERMISSIONS.create;
  readonly branchesUpdatePermission = TENANT_BRANCH_PERMISSIONS.update;
  readonly branchesDestroyPermission = TENANT_BRANCH_PERMISSIONS.destroy;
  readonly branchesExportPermission = TENANT_BRANCH_PERMISSIONS.export;
  readonly branchesImportPermission = TENANT_BRANCH_PERMISSIONS.import;
  readonly sortableColumns = SORTABLE_COLUMNS;

  readonly exportApi: ExportButtonApi = {
    start: () => this.branchesApi.startExport(this.query()),
    status: (jobId) => this.branchesApi.exportStatus(jobId),
    download: (jobId) => this.branchesApi.downloadExport(jobId),
  };

  readonly importDialogData: ImportDialogData = {
    api: {
      startImport: (payload) => this.branchesApi.startImport(payload),
      startImportValidation: (payload) => this.branchesApi.startImportValidation(payload),
      importValidationStatus: (jobId) => this.branchesApi.importValidationStatus(jobId),
    },
    titleKey: 'tenantBranches.import.title',
    overrideLabelKey: 'tenantBranches.import.overrideLabel',
    fileValidator: validateTenantBranchImportFile,
  };

  readonly query = this.list.query;
  readonly status = this.list.status;
  readonly page = this.list.page;
  readonly errorMessage = this.list.errorMessage;
  readonly sortState = this.list.sortState;

  readonly filterQuery: Signal<FilterBarQuery> = this.list.filterQuery;
  readonly isFiltered = this.list.isFiltered;
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.branchesCreatePermission)
      ? this.i18n.instant('tenantBranches.actions.create')
      : null,
  );
  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() =>
    buildTenantBranchFilterDefinitions(this.i18n, (query) =>
      this.tenantsApi.listDropdown(query.search),
    ),
  );
  readonly columns = translatedComputed<readonly DataTableColumn<TenantBranchListItem>[]>(() =>
    buildTenantBranchColumns(this.i18n),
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
    void this.router.navigate(['/tenant-branches/new']);
  }

  openImportDialog(): void {
    this.dialog.open<ImportDialogComponent, ImportDialogData, void>(ImportDialogComponent, {
      data: this.importDialogData,
    });
  }

  retry(): void {
    this.list.retry();
  }

  confirmDelete(branch: TenantBranchListItem): void {
    this.actions.confirmDelete(branch, { onSuccess: () => this.list.reload() });
  }
}
