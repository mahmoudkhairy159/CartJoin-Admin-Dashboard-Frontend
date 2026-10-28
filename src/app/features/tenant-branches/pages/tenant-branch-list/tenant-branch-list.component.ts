import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  input,
  OnInit,
  Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
import { exportButtonApi, importDialogApi } from '@shared/utils/crud-adapters';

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
export class TenantBranchListComponent implements OnInit {
  private readonly branchesApi = inject(TenantBranchesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly actions = createTenantBranchActions(this.branchesApi);

  private list!: ListPageController<TenantBranchListItem, TenantBranchFilters>;

  /** Fixed by tenant-detail; null keeps the cross-tenant routed list. */
  readonly scopedTenantId = input<number | null>(null);
  readonly isScoped = computed(() => this.scopedTenantId() !== null);
  readonly scopeQueryParams = computed(() => {
    const tenantId = this.scopedTenantId();
    return tenantId ? { tenantId } : null;
  });

  readonly branchesShowPermission = TENANT_BRANCH_PERMISSIONS.show;
  /** Whole-row destination; null when the admin lacks the show permission that gates View. */
  readonly rowLinkFor = (row: TenantBranchListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.branchesShowPermission)
      ? ['/tenant-branches', row.id]
      : null;
  readonly branchesCreatePermission = TENANT_BRANCH_PERMISSIONS.create;
  readonly branchesUpdatePermission = TENANT_BRANCH_PERMISSIONS.update;
  readonly branchesDestroyPermission = TENANT_BRANCH_PERMISSIONS.destroy;
  readonly branchesExportPermission = TENANT_BRANCH_PERMISSIONS.export;
  readonly branchesImportPermission = TENANT_BRANCH_PERMISSIONS.import;

  readonly exportApi: ExportButtonApi = exportButtonApi(this.branchesApi, () => this.query());

  readonly importDialogData: ImportDialogData = {
    api: importDialogApi(this.branchesApi),
    titleKey: 'tenantBranches.import.title',
    overrideLabelKey: 'tenantBranches.import.overrideLabel',
    fileValidator: validateTenantBranchImportFile,
  };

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
  readonly isFiltered = computed(() =>
    this.isScoped() ? Boolean(this.query().search) : this.list.isFiltered(),
  );
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.branchesCreatePermission)
      ? this.i18n.instant('tenantBranches.actions.create')
      : null,
  );
  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() =>
    this.isScoped()
      ? []
      : buildTenantBranchFilterDefinitions(this.i18n, (query) =>
          this.tenantsApi.listDropdown(query.search),
        ),
  );
  readonly columns = translatedComputed<readonly DataTableColumn<TenantBranchListItem>[]>(() =>
    buildTenantBranchColumns(this.i18n, { includeTenant: !this.isScoped() }),
  );

  ngOnInit(): void {
    this.list = new ListPageController<TenantBranchListItem, TenantBranchFilters>(
      {
        fetch: (query) => {
          const tenantId = this.scopedTenantId();
          return tenantId
            ? this.branchesApi.listByTenant(tenantId, query)
            : this.branchesApi.list(query);
        },
        filters: TENANT_BRANCH_FILTER_SPEC,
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

  clearFilters(): void {
    this.list.clearFilters();
  }

  goToCreate(): void {
    void this.router.navigate(['/tenant-branches/new'], {
      queryParams: { tenantId: this.scopedTenantId() },
    });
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
