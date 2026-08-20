import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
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
  FilterBarComponent,
  FilterBarQuery,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import {
  ListQuery,
  emptyPaginated,
  outOfRangePageParam,
  readListQuery,
  stringQueryValue,
} from '@shared/utils/list-query';
import { RolesApiService } from '../../services/roles-api.service';

const ROLES_SHOW_PERMISSION = 'roles.show' satisfies PermissionKey;
const ROLES_CREATE_PERMISSION = 'roles.create' satisfies PermissionKey;
const ROLES_UPDATE_PERMISSION = 'roles.update' satisfies PermissionKey;
const ROLES_DESTROY_PERMISSION = 'roles.destroy' satisfies PermissionKey;
const SUPER_ADMIN_ROLE_ID = 1;

/**
 * Column keys sent to the table as sortable (server-side sort headers). The
 * keys are real resource columns; `sortBy`/`sortDirection` ride the URL query
 * and the list request, forward-compatible with the backend filter.
 */
const SORTABLE_COLUMNS: readonly string[] = ['name', 'admins_count'];

type ListStatus = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-role-list',
  standalone: true,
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
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  template: `
    <app-entity-card
      [title]="'roles.list.title' | translate"
      [count]="page()?.pagination.total ?? null"
    >
      <div entityCardActions class="d-flex align-items-center">
        <app-filter-bar
          class="me-15"
          [searchLabel]="'nav.searchPlaceholder' | translate"
          [clearLabel]="'filters.clearAll' | translate"
          [initialQuery]="filterQuery()"
          (queryChange)="applyFilters($event)"
        />
        <app-action-button
          *appHasPermission="rolesCreatePermission"
          variant="primary"
          icon="ri-add-fill"
          testId="create-role"
          routerLink="/roles/new"
        >
          {{ 'roles.actions.create' | translate }}
        </app-action-button>
      </div>

      @if (status() === 'loading' && !page()) {
        <app-loading-block [label]="'roles.list.loading' | translate" />
      } @else if (status() === 'error' && !page()) {
          <app-error-state
            [title]="'roles.list.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="retry()"
          />
        } @else if (page(); as rolesPage) {
          <div
            class="roles-list__body"
            [class.is-refreshing]="status() === 'loading'"
            [attr.aria-busy]="status() === 'loading' ? 'true' : null"
          >
          @if (rolesPage.items.length > 0) {
            <app-data-table
              [columns]="columns()"
              [data]="rolesPage"
              [sortableColumns]="sortableColumns"
              [sort]="sortState()"
              (pageChange)="applyPage($event)"
              (sortChange)="applySort($event)"
            >
              <ng-template appDataTableCell="permissionType" let-role>
                <app-status-chip
                  [value]="role.permission_type"
                  [labelMap]="permissionTypeLabels()"
                />
              </ng-template>

              <ng-template appDataTableCell="actions" let-role>
                <!-- products-customers row convention: the row actions sit
                     behind one Tagus .dot-btn overflow trigger. -->
                <button
                  type="button"
                  mat-button
                  class="dot-btn"
                  #roleMenuTrigger="matMenuTrigger"
                  [class.is-open]="roleMenuTrigger.menuOpen"
                  [attr.data-testid]="'role-row-menu-' + role.id"
                  [attr.aria-label]="
                    'roles.list.actionsFor' | translate: { name: role.name }
                  "
                  [matMenuTriggerFor]="roleActionsMenu"
                >
                  <i class="ri-more-2-fill" aria-hidden="true"></i>
                </button>
                <mat-menu
                  #roleActionsMenu="matMenu"
                  class="dotMenu two monthMenu"
                  xPosition="before"
                >
                  <a
                    *appHasPermission="rolesShowPermission"
                    [attr.data-testid]="'role-detail-' + role.id"
                    mat-menu-item
                    class="position-relative"
                    [routerLink]="['/roles', role.id]"
                  >
                    <i class="ri-eye-line" aria-hidden="true"></i>
                    <span>{{ 'roles.actions.view' | translate }}</span>
                  </a>
                  <a
                    *appHasPermission="rolesUpdatePermission"
                    [attr.data-testid]="'edit-role-' + role.id"
                    mat-menu-item
                    class="position-relative"
                    [routerLink]="['/roles', role.id, 'edit']"
                  >
                    <i class="ri-pencil-line" aria-hidden="true"></i>
                    <span>{{ 'roles.actions.edit' | translate }}</span>
                  </a>
                  @if (role.id !== superAdminRoleId) {
                    <mat-divider />
                    <button
                      *appHasPermission="rolesDestroyPermission"
                      [attr.data-testid]="'delete-role-' + role.id"
                      mat-menu-item
                      class="position-relative menu-item--danger"
                      type="button"
                      (click)="confirmDelete(role)"
                    >
                      <i class="ri-delete-bin-line" aria-hidden="true"></i>
                      <span>{{ 'roles.actions.delete' | translate }}</span>
                    </button>
                  }
                </mat-menu>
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
          </div>
        }
    </app-entity-card>
  `,
  styles: `
    .roles-list__body.is-refreshing {
      opacity: 0.65;
      pointer-events: none;
      transition: opacity 0.2s ease;
    }

    @media (prefers-reduced-motion: reduce) {
      .roles-list__body.is-refreshing {
        transition: none;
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
  readonly sortableColumns = SORTABLE_COLUMNS;

  readonly query = signal<ListQuery>({});
  readonly status = signal<ListStatus>('loading');
  readonly page = signal<Paginated<Role> | null>(null);
  readonly errorMessage = signal('errors.generic');

  readonly sortState = computed<DataTableSort | null>(() => this.query().sort ?? null);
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
      // Every list leads with the record id — see admin-list for the rationale.
      { key: 'id', header: this.i18n.instant('table.columns.id') },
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
    const search = stringQueryValue(query['search']);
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
      .list({ page: query.page, per_page: query.per_page, search: query.search, sort: query.sort })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          const nextPage = page ?? emptyPaginated<Role>(query);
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

  private permissionTypeLabel(value: RolePermissionType): string {
    if (value === RolePermissionType.ALL) {
      return this.i18n.instant('roles.permissionType.all');
    }
    return this.i18n.instant('roles.permissionType.custom');
  }
}
