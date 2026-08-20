import { formatDate } from '@angular/common';
import { Component, DestroyRef, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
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
  ListQuery,
  emptyPaginated,
  outOfRangePageParam,
  positiveIntegerQueryValue,
  readListQuery,
  stringQueryValue,
  toListQueryParams,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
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

type ListStatus = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-admin-list',
  standalone: true,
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
  template: `
    <app-entity-card
      [title]="'admins.list.title' | translate"
      [count]="page()?.pagination.total ?? null"
    >
      <div entityCardActions class="d-flex align-items-center admins-list__toolbar">
        <app-filter-bar
          class="admins-list__filters"
          [searchLabel]="'nav.searchPlaceholder' | translate"
          [clearLabel]="'filters.clearAll' | translate"
          [filters]="filterDefinitions()"
          [initialQuery]="filterQuery()"
          (queryChange)="applyFilters($event)"
        />

        <div class="admins-list__actions-group d-flex align-items-center">
          <app-export-button
            *appHasPermission="adminsExportPermission"
            [api]="exportApi"
            filenamePrefix="admins_export"
          />

          <app-action-button
            *appHasPermission="adminsImportPermission"
            variant="secondary"
            icon="ri-upload-2-line"
            testId="open-import-dialog"
            (clicked)="openImportDialog()"
          >
            {{ 'export.actions.import' | translate }}
          </app-action-button>

          <app-action-button
            *appHasPermission="adminsCreatePermission"
            variant="primary"
            icon="ri-add-fill"
            testId="create-admin"
            routerLink="/admins/new"
          >
            {{ 'admins.actions.create' | translate }}
          </app-action-button>
        </div>
      </div>

      @if (status() === 'loading' && !page()) {
        <app-loading-block [label]="'admins.list.loading' | translate" />
      } @else if (status() === 'error' && !page()) {
          <app-error-state
            [title]="'admins.list.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="retry()"
          />
        } @else if (page(); as adminsPage) {
          <div
            class="admins-list__body"
            [class.is-refreshing]="status() === 'loading'"
            [attr.aria-busy]="status() === 'loading' ? 'true' : null"
          >
          @if (adminsPage.items.length > 0) {
            <app-data-table
              [columns]="columns()"
              [data]="adminsPage"
              [sortableColumns]="sortableColumns"
              [sort]="sortState()"
              (pageChange)="applyPage($event)"
              (sortChange)="applySort($event)"
            >
              <ng-template appDataTableCell="identity" let-admin>
                <app-user-info
                  [name]="admin.name"
                  [subtitle]="admin.username"
                  [imageUrl]="admin.image_url"
                />
              </ng-template>

              <ng-template appDataTableCell="is_active" let-admin>
                <app-status-chip [value]="admin.is_active" [labelMap]="activeLabels()" />
              </ng-template>

              <ng-template appDataTableCell="blocked" let-admin>
                <!-- Pin the polarity: blocked=1 is the negative state. -->
                <app-status-chip
                  [value]="admin.blocked"
                  [labelMap]="blockedLabels()"
                  [variant]="admin.blocked === 1 ? 'danger' : 'neutral'"
                />
              </ng-template>

              <ng-template appDataTableCell="phone" let-admin>
                <!-- Phone numbers are strictly LTR; without the isolation the
                     bidi algorithm moves the leading "+" to the end in RTL. -->
                <bdi dir="ltr">{{ admin.phone }}</bdi>
              </ng-template>

              <ng-template appDataTableCell="actions" let-admin>
                <span class="admins-list__actions d-inline-flex align-items-center">
                  <mat-slide-toggle
                    *appHasPermission="adminsUpdatePermission"
                    class="admins-list__status-toggle"
                    [attr.data-testid]="'toggle-admin-status-' + admin.id"
                    [checked]="admin.is_active === 1"
                    [ariaLabel]="'admins.actions.toggleStatus' | translate"
                    (click)="confirmToggleStatus(admin, $event)"
                  />

                  <!-- products-customers row convention: the navigational and
                       destructive actions live behind a single .dot-btn
                       trigger; the labelled status switch stays visible. -->
                  <button
                    type="button"
                    mat-button
                    class="dot-btn"
                    #adminMenuTrigger="matMenuTrigger"
                    [class.is-open]="adminMenuTrigger.menuOpen"
                    [attr.data-testid]="'admin-row-menu-' + admin.id"
                    [attr.aria-label]="'admins.list.actionsFor' | translate: { name: admin.name }"
                    [matMenuTriggerFor]="adminActionsMenu"
                  >
                    <i class="ri-more-2-fill" aria-hidden="true"></i>
                  </button>
                  <mat-menu
                    #adminActionsMenu="matMenu"
                    class="dotMenu two monthMenu"
                    xPosition="before"
                  >
                    <a
                      *appHasPermission="adminsShowPermission"
                      [attr.data-testid]="'admin-detail-' + admin.id"
                      mat-menu-item
                      class="position-relative"
                      [routerLink]="['/admins', admin.id]"
                    >
                      <i class="ri-eye-line" aria-hidden="true"></i>
                      <span>{{ 'admins.actions.view' | translate }}</span>
                    </a>
                    <a
                      *appHasPermission="adminsUpdatePermission"
                      [attr.data-testid]="'edit-admin-' + admin.id"
                      mat-menu-item
                      class="position-relative"
                      [routerLink]="['/admins', admin.id, 'edit']"
                    >
                      <i class="ri-pencil-line" aria-hidden="true"></i>
                      <span>{{ 'admins.actions.edit' | translate }}</span>
                    </a>
                    <mat-divider />
                    <button
                      *appHasPermission="adminsDestroyPermission"
                      [attr.data-testid]="'delete-admin-' + admin.id"
                      mat-menu-item
                      class="position-relative menu-item--danger"
                      type="button"
                      (click)="confirmDelete(admin)"
                    >
                      <i class="ri-delete-bin-line" aria-hidden="true"></i>
                      <span>{{ 'admins.actions.delete' | translate }}</span>
                    </button>
                    @if (admin.is_active === 1) {
                      <button
                        *appHasPermission="adminsDeactivatePermission"
                        [attr.data-testid]="'deactivate-admin-' + admin.id"
                        mat-menu-item
                        class="position-relative menu-item--danger"
                        type="button"
                        (click)="confirmDeactivate(admin)"
                      >
                        <i class="ri-user-forbid-line" aria-hidden="true"></i>
                        <span>{{ 'admins.actions.deactivate' | translate }}</span>
                      </button>
                    } @else {
                      <button
                        *appHasPermission="adminsReactivatePermission"
                        [attr.data-testid]="'reactivate-admin-' + admin.id"
                        mat-menu-item
                        class="position-relative"
                        type="button"
                        (click)="confirmReactivate(admin)"
                      >
                        <i class="ri-user-follow-line" aria-hidden="true"></i>
                        <span>{{ 'admins.actions.reactivate' | translate }}</span>
                      </button>
                    }
                  </mat-menu>
                </span>
              </ng-template>
            </app-data-table>
          } @else if (isFiltered()) {
            <app-empty-state
              icon="ri-filter-off-line"
              [title]="'admins.list.filteredEmpty.title' | translate"
              [description]="'admins.list.filteredEmpty.description' | translate"
              [actionLabel]="'admins.list.filteredEmpty.action' | translate"
              (action)="clearFilters()"
            />
          } @else {
            <app-empty-state
              icon="ri-admin-line"
              [title]="'admins.list.empty.title' | translate"
              [description]="'admins.list.empty.description' | translate"
              [actionLabel]="emptyActionLabel()"
              (action)="goToCreate()"
            />
          }
          </div>
        }
    </app-entity-card>
  `,
  styles: `
    /* Card-header action cluster: filter bar grows; Export/Import/Create stay
       a Tagus products-style button row (gap from .tagus-card-header-actions). */
    .admins-list__toolbar {
      flex: 1 1 auto;
      flex-wrap: wrap;
      gap: 10px;
      justify-content: flex-end;
      min-width: 0;
    }

    .admins-list__filters {
      flex: 1 1 240px;
      min-width: 0;
      margin-inline-end: 0;
    }

    .admins-list__actions-group {
      flex: 0 0 auto;
      flex-wrap: wrap;
      gap: 8px;
    }

    .admins-list__body.is-refreshing {
      opacity: 0.65;
      pointer-events: none;
      transition: opacity 0.2s ease;
    }

    @media (prefers-reduced-motion: reduce) {
      .admins-list__body.is-refreshing {
        transition: none;
      }
    }

    .admins-list__actions {
      gap: 10px;
      white-space: nowrap;
    }

    .admins-list__status-toggle {
      margin-inline-end: 5px;
    }

    @media (max-width: 767px) {
      .admins-list__toolbar {
        justify-content: stretch;
      }

      .admins-list__filters,
      .admins-list__actions-group {
        width: 100%;
      }

      .admins-list__actions-group {
        justify-content: flex-end;
      }

      .admins-list__actions {
        justify-content: flex-start;
      }
    }
  `,
})
export class AdminListComponent {
  private readonly adminsApi = inject(AdminsApiService);
  private readonly rolesApi = inject(RolesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(LOCALE_ID);
  private recoveringPage = false;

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

  readonly query = signal<ListQuery>({});
  readonly status = signal<ListStatus>('loading');
  readonly page = signal<Paginated<AdministratorListItem> | null>(null);
  readonly roleOptions = signal<readonly DropdownOption[]>([]);
  readonly errorMessage = signal('errors.generic');

  readonly sortState = computed<DataTableSort | null>(() => this.query().sort ?? null);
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
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const query = readListQuery(params);
      this.query.set(query);
      this.load(query);
    });
  }

  applyFilters(query: FilterBarQuery): void {
    const next: ListQuery = {
      search: stringQueryValue(query['search']),
      isActive: zeroOrOneQueryValue(query['isActive']),
      roleId: positiveIntegerQueryValue(query['roleId']),
      blocked: zeroOrOneQueryValue(query['blocked']),
      page: 1,
    };
    const params = toListQueryParams(next);

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        search: params['search'] ?? null,
        isActive: params['isActive'] ?? null,
        roleId: params['roleId'] ?? null,
        blocked: params['blocked'] ?? null,
        page: 1,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  applyPage(event: { page: number; per_page: number }): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toListQueryParams({ page: event.page, per_page: event.per_page }),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /**
   * Reflects the table's sort into the URL query (`sortBy`/`sortDirection`,
   * cleared on the third header click). Sorting restarts at page 1; the params
   * ride the list request forward-compatibly.
   */
  applySort(sort: DataTableSort | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        sortBy: sort?.field ?? null,
        sortDirection: sort?.direction ?? null,
        page: 1,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  clearFilters(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { search: null, isActive: null, roleId: null, blocked: null, page: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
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
    this.load(this.query());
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
          this.load(this.query());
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

  private load(query: ListQuery): void {
    this.status.set('loading');
    this.adminsApi
      .list(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          const nextPage = page ?? emptyPaginated<AdministratorListItem>(query);
          if (this.recoverOutOfRangePage(nextPage)) {
            return;
          }
          this.recoveringPage = false;
          this.page.set(nextPage);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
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
          this.load(this.query());
        },
        error: (error: ApiError) => this.toast.error(error.message),
      });
  }

  private recoverOutOfRangePage(page: Paginated<AdministratorListItem>): boolean {
    const targetPage = outOfRangePageParam(page, this.query().page);
    if (this.recoveringPage || targetPage === undefined) {
      return false;
    }

    this.recoveringPage = true;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: targetPage },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    return true;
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
