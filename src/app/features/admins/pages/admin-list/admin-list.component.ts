import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { AdministratorListItem } from '@domain/models/admin.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { RolesApiService } from '@features/roles/services/roles-api.service';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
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
import {
  positiveIntegerQueryValue,
  stringQueryValue,
  toListQueryParams,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
import { ListPageController } from '@shared/utils/list-page';
import { AdminsApiService } from '../../services/admins-api.service';

const ADMINS_SHOW_PERMISSION = 'admins.show' satisfies PermissionKey;
const ADMINS_CREATE_PERMISSION = 'admins.create' satisfies PermissionKey;
const ADMINS_UPDATE_PERMISSION = 'admins.update' satisfies PermissionKey;
const ADMINS_DESTROY_PERMISSION = 'admins.destroy' satisfies PermissionKey;
const ADMINS_DEACTIVATE_PERMISSION = 'admins.deactivate' satisfies PermissionKey;
const ADMINS_REACTIVATE_PERMISSION = 'admins.reactivate' satisfies PermissionKey;
const ADMINS_EXPORT_PERMISSION = 'admins.export' satisfies PermissionKey;
const ADMINS_IMPORT_PERMISSION = 'admins.import' satisfies PermissionKey;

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
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);

  /** URL-driven list pipeline shared with every other feature list page. */
  private readonly list = new ListPageController<AdministratorListItem>({
    fetch: (query) => this.adminsApi.list(query),
  });

  readonly adminsShowPermission = ADMINS_SHOW_PERMISSION;
  readonly adminsCreatePermission = ADMINS_CREATE_PERMISSION;
  readonly adminsUpdatePermission = ADMINS_UPDATE_PERMISSION;
  readonly adminsDestroyPermission = ADMINS_DESTROY_PERMISSION;
  readonly adminsDeactivatePermission = ADMINS_DEACTIVATE_PERMISSION;
  readonly adminsReactivatePermission = ADMINS_REACTIVATE_PERMISSION;
  readonly adminsExportPermission = ADMINS_EXPORT_PERMISSION;
  readonly adminsImportPermission = ADMINS_IMPORT_PERMISSION;
  readonly sortableColumns = SORTABLE_COLUMNS;

  /**
   * The export always carries the CURRENT list filters so the downloaded file
   * matches what the operator is looking at (contract: `exportFilters()` reads
   * `$request->all()`).
   */
  readonly exportApi: ExportButtonApi = {
    start: () => this.adminsApi.startExport(this.query()),
    status: (jobId) => this.adminsApi.exportStatus(jobId),
    download: (jobId) => this.adminsApi.downloadExport(jobId),
  };

  readonly importDialogData: ImportDialogData = {
    api: {
      startImport: (payload) => this.adminsApi.startImport(payload),
      startImportValidation: (payload) => this.adminsApi.startImportValidation(payload),
      importValidationStatus: (jobId) => this.adminsApi.importValidationStatus(jobId),
    },
  };

  readonly query = this.list.query;
  readonly status = this.list.status;
  readonly page = this.list.page;
  readonly errorMessage = this.list.errorMessage;
  readonly sortState = this.list.sortState;
  readonly roleOptions = signal<readonly DropdownOption[]>([]);

  readonly filterQuery = computed<FilterBarQuery>(() => {
    const query = this.query();
    return {
      search: query.search,
      isActive: query.isActive,
      roleId: query.roleId,
      blocked: query.blocked,
    };
  });
  readonly isFiltered = computed(() => {
    const query = this.query();
    return Boolean(
      query.search || query.isActive !== undefined || query.roleId || query.blocked !== undefined,
    );
  });
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.adminsCreatePermission)
      ? this.i18n.instant('admins.actions.create')
      : null,
  );
  readonly activeLabels = computed<Readonly<Record<0 | 1, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      0: this.i18n.instant('admins.status.inactive'),
      1: this.i18n.instant('admins.status.active'),
    };
  });
  readonly blockedLabels = computed<Readonly<Record<0 | 1, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      0: this.i18n.instant('admins.status.notBlocked'),
      1: this.i18n.instant('admins.status.blocked'),
    };
  });
  readonly filterDefinitions = computed<readonly FilterDefinition[]>(() => {
    this.i18n.catalogueVersion();
    return [
      {
        key: 'isActive',
        label: this.i18n.instant('admins.filters.active'),
        options: [
          { label: this.i18n.instant('admins.status.active'), value: 1 },
          { label: this.i18n.instant('admins.status.inactive'), value: 0 },
        ],
      },
      {
        key: 'roleId',
        label: this.i18n.instant('admins.filters.role'),
        options: this.roleOptions().map((role) => ({ label: role.name, value: role.id })),
      },
      {
        key: 'blocked',
        label: this.i18n.instant('admins.filters.blocked'),
        options: [
          { label: this.i18n.instant('admins.status.blocked'), value: 1 },
          { label: this.i18n.instant('admins.status.notBlocked'), value: 0 },
        ],
      },
    ];
  });
  readonly columns = computed<readonly DataTableColumn<AdministratorListItem>[]>(() => {
    this.i18n.catalogueVersion();
    return [
      // Every list leads with the record id: it is what operators quote in
      // support threads and what the URL of the detail page is keyed on.
      { key: 'id', header: this.i18n.instant('table.columns.id') },
      {
        key: 'identity',
        header: this.i18n.instant('admins.list.columns.identity'),
        cell: (admin) => `${admin.name} (${admin.username})`,
      },
      { key: 'email', header: this.i18n.instant('admins.list.columns.email') },
      { key: 'phone', header: this.i18n.instant('admins.list.columns.phone') },
      {
        key: 'role',
        header: this.i18n.instant('admins.list.columns.role'),
        cell: (admin) => admin.role.name,
      },
      {
        key: 'is_active',
        header: this.i18n.instant('admins.list.columns.active'),
        cell: (admin) => this.activeLabel(admin.is_active),
      },
      {
        key: 'blocked',
        header: this.i18n.instant('admins.list.columns.blocked'),
        cell: (admin) => this.blockedLabel(admin.blocked),
      },
      {
        key: 'created_at',
        header: this.i18n.instant('admins.list.columns.createdAt'),
        cell: (admin) => formatDate(admin.created_at, 'medium', this.locale),
      },
      {
        key: 'actions',
        header: this.i18n.instant('admins.list.actions'),
      },
    ];
  });

  constructor() {
    this.loadRoleOptions();
  }

  applyFilters(query: FilterBarQuery): void {
    const params = toListQueryParams({
      search: stringQueryValue(query['search']),
      isActive: zeroOrOneQueryValue(query['isActive']),
      roleId: positiveIntegerQueryValue(query['roleId']),
      blocked: zeroOrOneQueryValue(query['blocked']),
      page: 1,
    });

    this.list.updateQueryParams({
      search: params['search'] ?? null,
      isActive: params['isActive'] ?? null,
      roleId: params['roleId'] ?? null,
      blocked: params['blocked'] ?? null,
      page: 1,
    });
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  applySort(sort: DataTableSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.updateQueryParams({
      search: null,
      isActive: null,
      roleId: null,
      blocked: null,
      page: null,
    });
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
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'admins.delete.title',
          body: 'admins.delete.body',
          confirmLabel: 'admins.actions.delete',
          destructive: true,
        },
      })
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => this.adminsApi.destroy(admin.id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toast.success('admins.delete.success');
          this.list.reload();
        },
        error: (error: ApiError) => this.toast.error(error.message),
      });
  }

  confirmDeactivate(admin: AdministratorListItem): void {
    this.confirmStatusAction(
      {
        title: 'admins.statusActions.deactivate.title',
        body: 'admins.statusActions.deactivate.body',
        confirmLabel: 'admins.actions.deactivate',
        destructive: true,
      },
      () => this.adminsApi.deactivate(admin.id),
      'admins.statusActions.deactivate.success',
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
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data })
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => action()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          // Status endpoints return message-only envelopes. ApiClient.unwrap() discards the
          // message, so "changed" and "already in that state" are indistinguishable here.
          this.toast.success(successMessage);
          this.list.reload();
        },
        error: (error: ApiError) => this.toast.error(error.message),
      });
  }

  private activeLabel(value: 0 | 1): string {
    return value === 1
      ? this.i18n.instant('admins.status.active')
      : this.i18n.instant('admins.status.inactive');
  }

  private blockedLabel(value: 0 | 1): string {
    return value === 1
      ? this.i18n.instant('admins.status.blocked')
      : this.i18n.instant('admins.status.notBlocked');
  }
}
