import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Role } from '@domain/models/role.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableComponent, DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { FilterBarComponent, FilterBarQuery } from '@shared/components/filter-bar/filter-bar.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListQuery, readListQuery } from '@shared/utils/list-query';
import { RolesApiService } from '../../services/roles-api.service';

const ROLES_SHOW_PERMISSION = 'roles.show' satisfies PermissionKey;
const ROLES_CREATE_PERMISSION = 'roles.create' satisfies PermissionKey;
const ROLES_UPDATE_PERMISSION = 'roles.update' satisfies PermissionKey;
const ROLES_DESTROY_PERMISSION = 'roles.destroy' satisfies PermissionKey;
const SUPER_ADMIN_ROLE_ID = 1;

type ListStatus = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-role-list',
  standalone: true,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    HasPermissionDirective,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    ErrorStateComponent,
    FilterBarComponent,
    StatusChipComponent,
  ],
  template: `
    <section class="app-panel tagus-card roles-list">
      <header class="roles-list__header">
        <div>
          <h1>{{ 'roles.list.title' | translate }}</h1>
          <p class="app-muted">{{ 'roles.list.subtitle' | translate }}</p>
        </div>

        <a
          *appHasPermission="rolesCreatePermission"
          data-testid="create-role"
          mat-flat-button
          color="primary"
          routerLink="/roles/new"
        >
          {{ 'roles.actions.create' | translate }}
        </a>
      </header>

      <div class="app-panel__body roles-list__body">
        <app-filter-bar
          [searchLabel]="'filters.search' | translate"
          [clearLabel]="'filters.clearAll' | translate"
          [initialQuery]="filterQuery()"
          (queryChange)="applyFilters($event)"
        />

        @if (status() === 'loading') {
          <p class="roles-list__loading" role="status">{{ 'roles.list.loading' | translate }}</p>
        } @else if (status() === 'error') {
          <app-error-state
            [title]="'roles.list.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="retry()"
          />
        } @else if (page(); as rolesPage) {
          @if (rolesPage.items.length > 0) {
            <app-data-table
              [columns]="columns()"
              [data]="rolesPage"
              (pageChange)="applyPage($event)"
            >
              <ng-template appDataTableCell="permissionType" let-role>
                <app-status-chip [value]="role.permission_type" [labelMap]="permissionTypeLabels()" />
              </ng-template>

              <ng-template appDataTableCell="actions" let-role>
                <span class="roles-list__action-buttons">
                  <a
                    *appHasPermission="rolesShowPermission"
                    [attr.data-testid]="'role-detail-' + role.id"
                    mat-button
                    [routerLink]="['/roles', role.id]"
                  >
                    {{ 'roles.actions.view' | translate }}
                  </a>
                  <a
                    *appHasPermission="rolesUpdatePermission"
                    [attr.data-testid]="'edit-role-' + role.id"
                    mat-button
                    [routerLink]="['/roles', role.id, 'edit']"
                  >
                    {{ 'roles.actions.edit' | translate }}
                  </a>
                  @if (role.id !== superAdminRoleId) {
                    <button
                      *appHasPermission="rolesDestroyPermission"
                      [attr.data-testid]="'delete-role-' + role.id"
                      mat-button
                      color="warn"
                      type="button"
                      (click)="confirmDelete(role)"
                    >
                      {{ 'roles.actions.delete' | translate }}
                    </button>
                  }
                </span>
              </ng-template>
            </app-data-table>
          } @else if (isFiltered()) {
            <app-empty-state
              icon="ri-filter-off-line"
              [title]="'roles.list.filteredEmpty.title' | translate"
              [description]="'roles.list.filteredEmpty.description' | translate"
              [actionLabel]="'roles.list.filteredEmpty.action' | translate"
              (action)="clearFilters()"
            />
          } @else {
            <app-empty-state
              icon="ri-shield-user-line"
              [title]="'roles.list.empty.title' | translate"
              [description]="'roles.list.empty.description' | translate"
              [actionLabel]="emptyActionLabel()"
              (action)="goToCreate()"
            />
          }
        }
      </div>
    </section>
  `,
  styles: `
    .roles-list__header {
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

    .roles-list__header p {
      margin: 6px 0 0;
    }

    .roles-list__body {
      display: grid;
      gap: var(--app-space-5);
    }

    .roles-list__loading {
      margin: 0;
      padding: var(--app-space-8);
      text-align: center;
      color: var(--app-color-muted);
    }

    .roles-list__action-buttons {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--app-space-2);
    }

    @media (max-width: 767px) {
      .roles-list__header {
        display: grid;
      }

      .roles-list__action-buttons {
        justify-content: flex-start;
      }
    }
  `,
})
export class RoleListComponent {
  private readonly rolesApi = inject(RolesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private recoveringPage = false;

  readonly rolesShowPermission = ROLES_SHOW_PERMISSION;
  readonly rolesCreatePermission = ROLES_CREATE_PERMISSION;
  readonly rolesUpdatePermission = ROLES_UPDATE_PERMISSION;
  readonly rolesDestroyPermission = ROLES_DESTROY_PERMISSION;
  readonly superAdminRoleId = SUPER_ADMIN_ROLE_ID;

  readonly query = signal<ListQuery>({});
  readonly status = signal<ListStatus>('loading');
  readonly page = signal<Paginated<Role> | null>(null);
  readonly errorMessage = signal('errors.generic');

  readonly filterQuery = computed<FilterBarQuery>(() => {
    const query = this.query();
    return { search: query.search };
  });
  readonly isFiltered = computed(() => Boolean(this.query().search));
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.rolesCreatePermission)
      ? this.i18n.instant('roles.actions.create')
      : null,
  );
  readonly permissionTypeLabels = computed<Readonly<Record<RolePermissionType, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      [RolePermissionType.ALL]: this.i18n.instant('roles.permissionType.all'),
      [RolePermissionType.CUSTOM]: this.i18n.instant('roles.permissionType.custom'),
    };
  });
  readonly columns = computed<readonly DataTableColumn<Role>[]>(() => {
    this.i18n.catalogueVersion();
    return [
      { key: 'name', header: this.i18n.instant('roles.list.columns.name') },
      {
        key: 'description',
        header: this.i18n.instant('roles.list.columns.description'),
        cell: (role) => role.description ?? this.i18n.instant('roles.list.noDescription'),
      },
      {
        key: 'permissionType',
        header: this.i18n.instant('roles.list.columns.permissionType'),
        cell: (role) => this.permissionTypeLabel(role.permission_type),
      },
      {
        key: 'admins_count',
        header: this.i18n.instant('roles.list.columns.adminsCount'),
        cell: (role) => role.admins_count ?? 0,
      },
      {
        key: 'actions',
        header: this.i18n.instant('roles.list.actions'),
      },
    ];
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const query = readListQuery(params);
      this.query.set(query);
      this.load(query);
    });
  }

  applyFilters(query: FilterBarQuery): void {
    const search = stringValue(query['search']);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { search: search ?? null, page: 1 },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  applyPage(event: { page: number; per_page: number }): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: event.page, per_page: event.per_page },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  clearFilters(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { search: null, page: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  goToCreate(): void {
    void this.router.navigate(['/roles/new']);
  }

  retry(): void {
    this.load(this.query());
  }

  confirmDelete(role: Role): void {
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'roles.delete.title',
          body: 'roles.delete.body',
          confirmLabel: 'roles.actions.delete',
          destructive: true,
        },
      })
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => this.rolesApi.destroy(role.id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.toast.success('roles.delete.success');
          this.load(this.query());
        },
        error: (error: ApiError) => this.toast.error(error.message),
      });
  }

  private load(query: ListQuery): void {
    this.status.set('loading');
    this.rolesApi
      .list({ page: query.page, per_page: query.per_page, search: query.search })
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

  private recoverOutOfRangePage(page: Paginated<Role>): boolean {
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

  private permissionTypeLabel(value: RolePermissionType): string {
    if (value === RolePermissionType.ALL) {
      return this.i18n.instant('roles.permissionType.all');
    }
    return this.i18n.instant('roles.permissionType.custom');
  }
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function emptyPage(query: ListQuery): Paginated<Role> {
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
