import { formatDate } from '@angular/common';
import { Component, DestroyRef, LOCALE_ID, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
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
import { DataTableComponent, DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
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
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListQuery, readListQuery, toListQueryParams } from '@shared/utils/list-query';
import { AdminsApiService } from '../../services/admins-api.service';

const ADMINS_SHOW_PERMISSION = 'admins.show' satisfies PermissionKey;
const ADMINS_CREATE_PERMISSION = 'admins.create' satisfies PermissionKey;
const ADMINS_UPDATE_PERMISSION = 'admins.update' satisfies PermissionKey;
const ADMINS_DESTROY_PERMISSION = 'admins.destroy' satisfies PermissionKey;
const ADMINS_DEACTIVATE_PERMISSION = 'admins.deactivate' satisfies PermissionKey;
const ADMINS_REACTIVATE_PERMISSION = 'admins.reactivate' satisfies PermissionKey;
const ADMINS_EXPORT_PERMISSION = 'admins.export' satisfies PermissionKey;
const ADMINS_IMPORT_PERMISSION = 'admins.import' satisfies PermissionKey;

type ListStatus = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-admin-list',
  standalone: true,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatMenuModule,
    HasPermissionDirective,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    ImportDialogComponent,
    StatusChipComponent,
  ],
  template: `
    <section class="app-panel tagus-card admins-list">
      <header class="admins-list__header">
        <div>
          <h1>{{ 'admins.list.title' | translate }}</h1>
          <p class="app-muted">{{ 'admins.list.subtitle' | translate }}</p>
        </div>

        <div class="admins-list__header-actions">
          <app-export-button
            *appHasPermission="adminsExportPermission"
            [api]="exportApi"
            filenamePrefix="admins_export"
          />

          <button
            *appHasPermission="adminsImportPermission"
            data-testid="open-import-dialog"
            mat-stroked-button
            type="button"
            (click)="openImportDialog()"
          >
            <i class="ri-upload-2-line" aria-hidden="true"></i>
            {{ 'export.actions.import' | translate }}
          </button>

          <a
            *appHasPermission="adminsCreatePermission"
            data-testid="create-admin"
            mat-flat-button
            color="primary"
            routerLink="/admins/new"
          >
            {{ 'admins.actions.create' | translate }}
          </a>
        </div>
      </header>

      <div class="app-panel__body admins-list__body">
        <app-filter-bar
          [searchLabel]="'filters.search' | translate"
          [clearLabel]="'filters.clearAll' | translate"
          [filters]="filterDefinitions()"
          [initialQuery]="filterQuery()"
          (queryChange)="applyFilters($event)"
        />

        @if (status() === 'loading') {
          <p class="admins-list__loading" role="status">{{ 'admins.list.loading' | translate }}</p>
        } @else if (status() === 'error') {
          <app-error-state
            [title]="'admins.list.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="retry()"
          />
        } @else if (page(); as adminsPage) {
          @if (adminsPage.items.length > 0) {
            <app-data-table
              [columns]="columns()"
              [data]="adminsPage"
              (pageChange)="applyPage($event)"
            >
              <ng-template appDataTableCell="identity" let-admin>
                <span class="admins-list__identity">
                  @if (admin.image_url; as imageUrl) {
                    <img [src]="imageUrl" alt="" />
                  } @else {
                    <span class="admins-list__avatar" aria-hidden="true">{{ initials(admin.name) }}</span>
                  }
                  <span>
                    <span class="admins-list__name">{{ admin.name }}</span>
                    <span class="app-muted">{{ admin.username }}</span>
                  </span>
                </span>
              </ng-template>

              <ng-template appDataTableCell="is_active" let-admin>
                <app-status-chip [value]="admin.is_active" [labelMap]="activeLabels()" />
              </ng-template>

              <ng-template appDataTableCell="blocked" let-admin>
                <app-status-chip [value]="admin.blocked" [labelMap]="blockedLabels()" />
              </ng-template>

              <ng-template appDataTableCell="phone" let-admin>
                <!-- Phone numbers are strictly LTR; without the isolation the
                     bidi algorithm moves the leading "+" to the end in RTL. -->
                <bdi dir="ltr">{{ admin.phone }}</bdi>
              </ng-template>

              <ng-template appDataTableCell="actions" let-admin>
                <span class="admins-list__action-buttons">
                  <label
                    *appHasPermission="adminsUpdatePermission"
                    class="admins-list__status-toggle"
                    [attr.data-testid]="'toggle-admin-status-' + admin.id"
                  >
                    <input
                      type="checkbox"
                      role="switch"
                      [checked]="admin.is_active === 1"
                      [attr.aria-label]="'admins.actions.toggleStatus' | translate"
                      (click)="confirmToggleStatus(admin, $event)"
                    />
                    <span class="admins-list__switch-track" aria-hidden="true">
                      <span class="admins-list__switch-thumb"></span>
                    </span>
                  </label>

                  <!-- Tagus members-list row convention: the navigational and
                       destructive actions live behind a single overflow trigger;
                       the labelled status switch stays visible beside it. -->
                  <button
                    type="button"
                    class="admins-list__menu-trigger"
                    [attr.data-testid]="'admin-row-menu-' + admin.id"
                    mat-icon-button
                    [matMenuTriggerFor]="adminActionsMenu"
                    [attr.aria-label]="'admins.list.actionsFor' | translate: { name: admin.name }"
                  >
                    <i class="ri-more-2-fill" aria-hidden="true"></i>
                  </button>
                  <mat-menu #adminActionsMenu="matMenu" class="app-menu-dropdown" xPosition="before">
                    <a
                      *appHasPermission="adminsShowPermission"
                      [attr.data-testid]="'admin-detail-' + admin.id"
                      mat-menu-item
                      [routerLink]="['/admins', admin.id]"
                    >
                      <i class="ri-eye-line" aria-hidden="true"></i>
                      <span>{{ 'admins.actions.view' | translate }}</span>
                    </a>
                    <a
                      *appHasPermission="adminsUpdatePermission"
                      [attr.data-testid]="'edit-admin-' + admin.id"
                      mat-menu-item
                      [routerLink]="['/admins', admin.id, 'edit']"
                    >
                      <i class="ri-pencil-line" aria-hidden="true"></i>
                      <span>{{ 'admins.actions.edit' | translate }}</span>
                    </a>
                    <button
                      *appHasPermission="adminsDestroyPermission"
                      [attr.data-testid]="'delete-admin-' + admin.id"
                      class="mat-mdc-menu-item--danger"
                      mat-menu-item
                      type="button"
                      (click)="confirmDelete(admin)"
                    >
                      <i class="ri-delete-bin-line" aria-hidden="true"></i>
                      <span>{{ 'admins.actions.delete' | translate }}</span>
                    </button>
                    <button
                      *appHasPermission="adminsDeactivatePermission"
                      [attr.data-testid]="'deactivate-admin-' + admin.id"
                      class="mat-mdc-menu-item--danger"
                      mat-menu-item
                      type="button"
                      (click)="confirmDeactivate(admin)"
                    >
                      <i class="ri-user-forbid-line" aria-hidden="true"></i>
                      <span>{{ 'admins.actions.deactivate' | translate }}</span>
                    </button>
                    <button
                      *appHasPermission="adminsReactivatePermission"
                      [attr.data-testid]="'reactivate-admin-' + admin.id"
                      mat-menu-item
                      type="button"
                      (click)="confirmReactivate(admin)"
                    >
                      <i class="ri-user-follow-line" aria-hidden="true"></i>
                      <span>{{ 'admins.actions.reactivate' | translate }}</span>
                    </button>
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
        }
      </div>
    </section>
  `,
  styles: `
    .admins-list__header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--app-space-4);
      padding: var(--app-space-5) var(--app-space-6);
      border-block-end: 1px solid var(--app-color-border);
    }

    h1 {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 700;
    }

    .admins-list__header p {
      margin: 6px 0 0;
    }

    /* Tagus card-header action area: the export, import, and create controls
     * sit together at the inline-end of the header row. */
    .admins-list__header-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: var(--app-space-2);
      flex-wrap: wrap;
    }

    .admins-list__body {
      display: grid;
      gap: var(--app-space-5);
    }

    .admins-list__loading {
      margin: 0;
      padding: var(--app-space-8);
      color: var(--app-color-muted);
      text-align: center;
    }

    .admins-list__identity,
    .admins-list__action-buttons {
      display: flex;
      align-items: center;
      gap: var(--app-space-2);
    }

    .admins-list__identity img,
    .admins-list__avatar {
      width: 36px;
      height: 36px;
      flex: 0 0 auto;
      border-radius: 50%;
    }

    .admins-list__identity img {
      object-fit: cover;
    }

    .admins-list__avatar {
      display: grid;
      place-items: center;
      color: var(--app-color-muted);
      background: var(--app-color-surface-muted);
      border: 1px solid var(--app-color-border);
      font-weight: 700;
    }

    .admins-list__name {
      display: block;
      font-weight: 700;
    }

    .admins-list__action-buttons {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: var(--app-space-2);
      /* Overflow-menu pattern: switch + trigger must share one line so the
         row height stays driven by the identity cell, not the actions. */
      flex-wrap: nowrap;
      white-space: nowrap;
    }

    .admins-list__menu-trigger {
      width: 36px;
      height: 36px;
      padding: 0;
      flex: 0 0 auto;
      color: var(--app-color-text);
    }

    .admins-list__status-toggle {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: var(--app-space-2);
      min-height: 36px;
      color: var(--app-color-heading);
      font-size: 0.875rem;
      cursor: pointer;
    }

    .admins-list__status-toggle input {
      position: absolute;
      opacity: 0;
      pointer-events: none;
    }

    .admins-list__switch-track {
      position: relative;
      width: 38px;
      height: 20px;
      flex: 0 0 auto;
      border-radius: 999px;
      background: var(--app-color-border);
      transition: background 160ms ease;
    }

    .admins-list__switch-thumb {
      position: absolute;
      top: 3px;
      left: 3px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: var(--app-color-surface);
      box-shadow: var(--app-shadow-sm);
      transition: transform 160ms ease;
    }

    .admins-list__status-toggle input:checked + .admins-list__switch-track {
      background: var(--app-color-primary);
    }

    .admins-list__status-toggle input:checked + .admins-list__switch-track .admins-list__switch-thumb {
      transform: translateX(18px);
    }

    .admins-list__status-toggle input:focus-visible + .admins-list__switch-track {
      outline: 2px solid var(--app-color-primary);
      outline-offset: 2px;
    }

    @media (max-width: 767px) {
      .admins-list__header {
        display: grid;
      }

      .admins-list__header-actions {
        justify-content: flex-start;
      }

      .admins-list__action-buttons {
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
    return Boolean(query.search || query.isActive !== undefined || query.roleId || query.blocked !== undefined);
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
      search: stringValue(query['search']),
      isActive: zeroOrOneValue(query['isActive']),
      roleId: positiveNumberValue(query['roleId']),
      blocked: zeroOrOneValue(query['blocked']),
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

  initials(name: string): string {
    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
    return initials || '?';
  }

  private load(query: ListQuery): void {
    this.status.set('loading');
    this.adminsApi
      .list(query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          const nextPage = page ?? emptyPage(query);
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
    const currentQuery = this.query();
    if (
      this.recoveringPage ||
      page.pagination.current_page <= page.pagination.last_page ||
      !currentQuery.page
    ) {
      return false;
    }

    this.recoveringPage = true;
    const targetPage = page.pagination.total === 0 ? null : Math.max(page.pagination.last_page, 1);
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

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function positiveNumberValue(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function zeroOrOneValue(value: unknown): 0 | 1 | undefined {
  return value === 0 || value === '0' ? 0 : value === 1 || value === '1' ? 1 : undefined;
}

function emptyPage(query: ListQuery): Paginated<AdministratorListItem> {
  return {
    items: [],
    pagination: {
      total: 0,
      per_page: query.per_page ?? 10,
      current_page: query.page ?? 1,
      last_page: 1,
      from: null,
      to: null,
    },
  };
}
