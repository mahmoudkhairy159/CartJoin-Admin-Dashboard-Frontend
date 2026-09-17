import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ADMIN_PERMISSIONS } from '@features/admins/admins.permissions';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { AdministratorListItem } from '@domain/models/admin.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { RolesApiService } from '@features/roles/services/roles-api.service';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableColumn,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  ExportButtonApi,
  ExportButtonComponent,
} from '@shared/components/export-button/export-button.component';
import {
  ImportDialogComponent,
  ImportDialogData,
} from '@shared/components/import-dialog/import-dialog.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { ListPageController } from '@shared/utils/list-page';
import { ADMIN_FILTER_SPEC, AdminFilters } from '../../models/admin-filters.model';
import {
  adminActiveLabels,
  adminBlockedLabels,
  buildAdminColumns,
  buildAdminFilterDefinitions,
} from './admin-list-view';
import { AdminsApiService } from '../../services/admins-api.service';
import { exportButtonApi, importDialogApi } from '@shared/utils/crud-adapters';

/**
 * Column keys sent to the table as sortable (server-side sort headers). The
 * keys are real resource columns; `sortBy`/`sortDirection` ride the URL query
 * and the list request, forward-compatible with the backend filter.
 */
const SORTABLE_COLUMNS: readonly string[] = ['email', 'created_at'];

@Component({
  selector: 'app-admin-list',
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
  templateUrl: './admin-list.component.html',
  styleUrl: './admin-list.component.scss',
})
export class AdminListComponent {
  private readonly adminsApi = inject(AdminsApiService);
  private readonly rolesApi = inject(RolesApiService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);
  private readonly confirm = createConfirmAction();

  /** URL-driven list pipeline shared with every other feature list page. */
  private readonly list = new ListPageController<AdministratorListItem, AdminFilters>({
    fetch: (query) => this.adminsApi.list(query),
    filters: ADMIN_FILTER_SPEC,
  });

  readonly adminsShowPermission = ADMIN_PERMISSIONS.show;
  readonly adminsCreatePermission = ADMIN_PERMISSIONS.create;
  readonly adminsUpdatePermission = ADMIN_PERMISSIONS.update;
  readonly adminsDestroyPermission = ADMIN_PERMISSIONS.destroy;
  readonly adminsReactivatePermission = ADMIN_PERMISSIONS.reactivate;
  readonly adminsExportPermission = ADMIN_PERMISSIONS.export;
  readonly adminsImportPermission = ADMIN_PERMISSIONS.import;

  detailLink(row: AdministratorListItem): (string | number)[] {
    return ['/admins', row.id];
  }

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: AdministratorListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.adminsShowPermission)
      ? this.detailLink(row)
      : null;
  readonly sortableColumns = SORTABLE_COLUMNS;

  /**
   * The export always carries the CURRENT list filters so the downloaded file
   * matches what the operator is looking at (contract: `exportFilters()` reads
   * `$request->all()`).
   */
  readonly exportApi: ExportButtonApi = exportButtonApi(this.adminsApi, () => this.query());

  readonly importDialogData: ImportDialogData = {
    api: importDialogApi(this.adminsApi),
    templateKey: 'admins',
  };

  readonly query = this.list.query;
  readonly status = this.list.status;
  readonly page = this.list.page;
  readonly errorMessage = this.list.errorMessage;
  readonly sortState = this.list.sortState;
  readonly roleOptions = signal<readonly DropdownOption[]>([]);

  readonly filterQuery: Signal<FilterBarQuery> = this.list.filterQuery;
  readonly isFiltered = this.list.isFiltered;
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.adminsCreatePermission)
      ? this.i18n.instant('admins.actions.create')
      : null,
  );
  readonly activeLabels = translatedComputed(() => adminActiveLabels(this.i18n));
  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() =>
    buildAdminFilterDefinitions(this.i18n, this.roleOptions()),
  );
  readonly columns = translatedComputed<readonly DataTableColumn<AdministratorListItem>[]>(() =>
    buildAdminColumns(this.i18n, this.locale, this.activeLabels()),
  );

  constructor() {
    this.loadRoleOptions();
  }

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
    void this.router.navigate(['/admins/new']);
  }

  openImportDialog(): void {
    this.dialog.open<ImportDialogComponent, ImportDialogData, void>(ImportDialogComponent, {
      data: this.importDialogData,
    });
  }

  retry(): void {
    this.list.retry();
  }

  confirmDelete(admin: AdministratorListItem): void {
    this.confirm.run(
      {
        title: 'admins.delete.title',
        body: 'admins.delete.body',
        confirmLabel: 'admins.actions.delete',
        destructive: true,
      },
      () => this.adminsApi.destroy(admin.id),
      { success: 'admins.delete.success', onSuccess: () => this.list.reload() },
    );
  }

  confirmReactivate(admin: AdministratorListItem): void {
    this.confirmStatusAction(
      {
        title: 'admins.statusActions.reactivate.title',
        body: 'admins.statusActions.reactivate.body',
        confirmLabel: 'admins.actions.reactivate',
      },
      () => this.adminsApi.reactivate(admin.id),
      'admins.statusActions.reactivate.success',
    );
  }

  confirmToggleStatus(admin: AdministratorListItem, event: MouseEvent): void {
    event.preventDefault();
    this.confirmStatusAction(
      {
        title: 'admins.statusActions.toggle.title',
        body: 'admins.statusActions.toggle.body',
        confirmLabel: 'admins.actions.toggleStatus',
      },
      () => this.adminsApi.toggleStatus(admin.id),
      'admins.statusActions.toggle.success',
    );
  }

  private loadRoleOptions(): void {
    this.rolesApi
      .listDropdown()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.roleOptions.set(page?.items ?? []),
        error: () => this.roleOptions.set([]),
      });
  }

  private confirmStatusAction(
    data: ConfirmDialogData,
    action: () => Observable<void | undefined>,
    successMessage: string,
  ): void {
    this.confirm.run(data, action, {
      success: successMessage,
      onSuccess: () => this.list.reload(),
    });
  }
}
