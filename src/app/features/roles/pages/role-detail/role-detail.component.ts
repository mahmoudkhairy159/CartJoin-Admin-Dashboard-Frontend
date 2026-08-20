import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { AdministratorListItem } from '@domain/models/admin.model';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { RoleDetail } from '@domain/models/role.model';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { emptyPaginated } from '@shared/utils/list-query';
import { personInitials } from '@shared/utils/person-initials';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { RolesApiService } from '../../services/roles-api.service';

const ROLES_UPDATE_PERMISSION = 'roles.update' satisfies PermissionKey;
const ROLES_DESTROY_PERMISSION = 'roles.destroy' satisfies PermissionKey;
const ADMINS_SHOW_PERMISSION = 'admins.show' satisfies PermissionKey;
const SUPER_ADMIN_ROLE_ID = 1;

/** Tab identities, mirrored into `?tab=` so a tab is linkable and survives reload. */
const TABS = ['details', 'admins'] as const;
type RoleDetailTab = (typeof TABS)[number];

type DetailStatus = 'loading' | 'ready' | 'error' | 'not-found';
type AdminsStatus = 'idle' | 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-role-detail',
  standalone: true,
  imports: [
    RouterLink,
    TranslatePipe,
    MatCardModule,
    MatTabsModule,
    ActionButtonComponent,
    HasPermissionDirective,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatusChipComponent,
    UserInfoComponent,
  ],
  template: `
    <!-- Header card: identity + record actions, kept outside the tab strip so
         Edit/Delete never move when the tab changes. Composed from the Tagus
         pages/profile header recipe (hera-blue avatar tile + h4 + chips). -->
    <mat-card class="mb-25 tagus-card role-detail__hero">
      <mat-card-content>
        <div class="role-detail__identity">
          <div class="role-detail__person">
            <span class="role-detail__badge" aria-hidden="true">
              @if (role(); as currentRole) {
                {{ initials(currentRole.name) }}
              } @else {
                <i class="ri-shield-user-line"></i>
              }
            </span>

            <div class="role-detail__headline">
              <h4 class="fw-semibold mb-0">
                {{ role()?.name ?? ('roles.detail.title' | translate) }}
              </h4>
              @if (role(); as currentRole) {
                <p class="muted-color role-detail__description mb-0">
                  {{ currentRole.description ?? ('roles.detail.noDescription' | translate) }}
                </p>
                <div class="role-detail__chips">
                  <app-status-chip
                    [value]="currentRole.permission_type"
                    [labelMap]="permissionTypeLabels()"
                  />
                  <span class="role-detail__meta-chip">
                    <i class="ri-team-line" aria-hidden="true"></i>
                    {{
                      'roles.detail.adminsChip'
                        | translate: { count: currentRole.admins_count ?? 0 }
                    }}
                  </span>
                  <span class="role-detail__meta-chip">
                    <i class="ri-key-2-line" aria-hidden="true"></i>
                    {{ 'roles.detail.permissionsChip' | translate: { count: grantedCount() } }}
                  </span>
                </div>
              }
            </div>
          </div>

          @if (role(); as currentRole) {
            <div class="role-detail__actions">
              <app-action-button
                *appHasPermission="rolesUpdatePermission"
                variant="secondary"
                icon="ri-pencil-line"
                [testId]="'edit-role-' + currentRole.id"
                [routerLink]="['/roles', currentRole.id, 'edit']"
              >
                {{ 'roles.actions.edit' | translate }}
              </app-action-button>
              @if (currentRole.id !== superAdminRoleId) {
                <app-action-button
                  *appHasPermission="rolesDestroyPermission"
                  variant="danger"
                  icon="ri-delete-bin-line"
                  [testId]="'delete-role-' + currentRole.id"
                  (clicked)="confirmDelete(currentRole)"
                >
                  {{ 'roles.actions.delete' | translate }}
                </app-action-button>
              }
            </div>
          }
        </div>
      </mat-card-content>
    </mat-card>

    @if (status() === 'loading') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-loading-block [label]="'roles.detail.loading' | translate" />
        </mat-card-content>
      </mat-card>
    } @else if (status() === 'not-found') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-not-found-state
            [title]="'roles.detail.notFound.title' | translate"
            [description]="'roles.detail.notFound.description' | translate"
            [actionLabel]="'roles.actions.backToList' | translate"
            (action)="backToList()"
          />
        </mat-card-content>
      </mat-card>
    } @else if (status() === 'error') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-error-state
            [title]="'roles.detail.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="reload()"
          />
        </mat-card-content>
      </mat-card>
    } @else if (role(); as currentRole) {
      <!-- ui-kit/tabs: a mat-tab-group inside a tagus-card. The selected index
           rides the tab query param, so the view is shareable and survives a
           reload. -->
      <mat-card class="mb-25 tagus-card role-detail__tabs">
        <mat-card-content>
          <mat-tab-group
            mat-stretch-tabs="false"
            mat-align-tabs="start"
            data-testid="role-detail-tabs"
            [selectedIndex]="selectedTabIndex()"
            (selectedIndexChange)="selectTab($event)"
          >
            <mat-tab>
              <ng-template mat-tab-label>
                <i class="ri-information-line role-detail__tab-icon" aria-hidden="true"></i>
                {{ 'roles.detail.tabs.details' | translate }}
              </ng-template>

              <div class="role-detail__tab-body">
                <!-- personal-info .list rows: bold label, muted value, hairline
                     separators that swap with the dark surface. -->
                <dl class="tagus-dl mb-25">
                  <div>
                    <dt class="fw-semibold">{{ 'roles.detail.fields.name' | translate }}</dt>
                    <dd class="gray-color">{{ currentRole.name }}</dd>
                  </div>
                  <div>
                    <dt class="fw-semibold">{{ 'roles.detail.fields.description' | translate }}</dt>
                    <dd class="gray-color">
                      {{ currentRole.description ?? ('roles.detail.noDescription' | translate) }}
                    </dd>
                  </div>
                  <div>
                    <dt class="fw-semibold">
                      {{ 'roles.detail.fields.permissionType' | translate }}
                    </dt>
                    <dd class="gray-color">{{ permissionTypeLabel(currentRole) }}</dd>
                  </div>
                  <div>
                    <dt class="fw-semibold">{{ 'roles.detail.fields.adminsCount' | translate }}</dt>
                    <dd class="gray-color">{{ currentRole.admins_count ?? 0 }}</dd>
                  </div>
                </dl>

                <section class="role-detail__permissions">
                  <h5 class="fw-semibold mb-0">
                    {{ 'roles.detail.permissions.title' | translate }}
                  </h5>
                  @if (currentRole.permission_type === rolePermissionType.ALL) {
                    <!-- An ALL grant has no key list to render; say so with the
                         same emphasis the chip groups would have carried. -->
                    <div class="role-detail__all-grant">
                      <i class="ri-shield-check-line" aria-hidden="true"></i>
                      <span>{{ 'roles.detail.permissions.all' | translate }}</span>
                    </div>
                  } @else if (groupedCustomPermissions().length > 0) {
                    <div class="role-detail__permission-groups">
                      @for (group of groupedCustomPermissions(); track group.label) {
                        <section class="role-detail__permission-group">
                          <h6 class="fw-semibold mb-0">
                            {{ group.label }}
                            <span class="role-detail__group-count">
                              {{ group.permissions.length }}
                            </span>
                          </h6>
                          <ul class="role-detail__permission-chips">
                            @for (permission of group.permissions; track permission.key) {
                              <li>
                                <app-status-chip
                                  [value]="permission.key"
                                  [labelMap]="permissionLabelMap()"
                                  variant="neutral"
                                />
                              </li>
                            }
                          </ul>
                        </section>
                      }
                    </div>
                  } @else {
                    <app-empty-state
                      icon="ri-key-2-line"
                      [title]="'roles.detail.permissions.empty' | translate"
                    />
                  }
                </section>
              </div>
            </mat-tab>

            @if (canViewAdmins()) {
              <mat-tab>
                <ng-template mat-tab-label>
                  <i class="ri-team-line role-detail__tab-icon" aria-hidden="true"></i>
                  {{ 'roles.detail.tabs.admins' | translate }}
                  @if (adminsTotal() !== null) {
                    <span class="role-detail__tab-count">{{ adminsTotal() }}</span>
                  }
                </ng-template>

                <!-- Deferred until the tab is first opened: the role admins are
                     a separate GET /admins?roleId= request. -->
                <ng-template matTabContent>
                  <div class="role-detail__tab-body" data-testid="role-admins-tab">
                    @if (adminsStatus() === 'loading' && !adminsPage()) {
                      <app-loading-block [label]="'admins.list.loading' | translate" />
                    } @else if (adminsStatus() === 'error' && !adminsPage()) {
                      <app-error-state
                        [title]="'admins.list.error.title' | translate"
                        [message]="adminsErrorMessage() | translate"
                        [retryLabel]="'actions.retry' | translate"
                        (retry)="reloadAdmins()"
                      />
                    } @else if (adminsPage(); as page) {
                      <div
                        [class.is-refreshing]="adminsStatus() === 'loading'"
                        [attr.aria-busy]="adminsStatus() === 'loading' ? 'true' : null"
                      >
                        @if (page.items.length > 0) {
                          <app-data-table
                            [columns]="adminColumns()"
                            [data]="page"
                            (pageChange)="applyAdminsPage($event)"
                          >
                            <ng-template appDataTableCell="identity" let-admin>
                              <app-user-info
                                [name]="admin.name"
                                [subtitle]="admin.username"
                                [imageUrl]="admin.image_url"
                              />
                            </ng-template>

                            <ng-template appDataTableCell="phone" let-admin>
                              <!-- Strictly LTR: isolate so the leading "+" is not
                                   reordered by the RTL paragraph direction. -->
                              <bdi dir="ltr">{{ admin.phone }}</bdi>
                            </ng-template>

                            <ng-template appDataTableCell="is_active" let-admin>
                              <app-status-chip
                                [value]="admin.is_active"
                                [labelMap]="activeLabels()"
                              />
                            </ng-template>

                            <ng-template appDataTableCell="actions" let-admin>
                              <a
                                class="role-detail__row-link"
                                [attr.data-testid]="'role-admin-detail-' + admin.id"
                                [attr.aria-label]="
                                  'admins.list.actionsFor' | translate: { name: admin.name }
                                "
                                [routerLink]="['/admins', admin.id]"
                              >
                                <i class="ri-eye-line" aria-hidden="true"></i>
                                <span>{{ 'admins.actions.view' | translate }}</span>
                              </a>
                            </ng-template>
                          </app-data-table>
                        } @else {
                          <app-empty-state
                            icon="ri-team-line"
                            [title]="'roles.detail.admins.empty.title' | translate"
                            [description]="'roles.detail.admins.empty.description' | translate"
                            [actionLabel]="'roles.detail.admins.empty.action' | translate"
                            (action)="goToFilteredAdmins()"
                          />
                        }
                      </div>
                    }
                  </div>
                </ng-template>
              </mat-tab>
            }
          </mat-tab-group>
        </mat-card-content>
      </mat-card>
    }
  `,
  styles: `
    /* Header — pages/profile identity block, with a hera-blue initials tile
       standing in for the avatar a role does not have. */
    .role-detail__identity {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .role-detail__person {
      display: flex;
      align-items: center;
      gap: 18px;
      min-width: 0;
      flex: 1 1 280px;
    }

    .role-detail__badge {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      width: 62px;
      height: 62px;
      border-radius: 12px;
      background: rgba(85, 112, 241, 0.12);
      color: var(--heraBlueColor);
      font-size: 22px;
      font-weight: 600;
      line-height: 1;
      text-transform: uppercase;

      i {
        font-size: 28px;
      }
    }

    .role-detail__headline {
      min-width: 0;

      h4 {
        font-size: 20px;
        color: var(--blackColor);
        overflow-wrap: anywhere;
      }
    }

    .role-detail__description {
      margin-block: 5px 10px;
      font-size: 13.5px;
      overflow-wrap: anywhere;
    }

    .role-detail__chips {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }

    /* ui-kit chip geometry on a neutral surface — factual counts, so they must
       not read as a status. */
    .role-detail__meta-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 11px;
      border-radius: 30px;
      background-color: #f4f4f4;
      color: var(--paragraphColor);
      font-size: 13px;
      font-weight: 500;
      line-height: 20px;

      i {
        font-size: 15px;
        line-height: 1;
      }
    }

    .role-detail__actions {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      flex: 0 1 auto;
    }

    /* The tab header spans the card, so cancel the card-content padding at the
       top and let the tab body carry it instead. */
    .role-detail__tabs mat-card-content {
      padding-block-start: 0;
    }

    .role-detail__tab-icon {
      margin-inline-end: 8px;
      font-size: 16px;
      line-height: 1;
    }

    .role-detail__tab-count {
      margin-inline-start: 8px;
      padding: 1px 8px;
      border-radius: 30px;
      background-color: rgba(85, 112, 241, 0.12);
      color: var(--heraBlueColor);
      font-size: 12px;
      font-weight: 600;
      line-height: 18px;
    }

    .role-detail__tab-body {
      padding-block-start: 25px;
    }

    .role-detail__tab-body .is-refreshing {
      opacity: 0.65;
      pointer-events: none;
      transition: opacity 0.2s ease;
    }

    .role-detail__permissions {
      display: grid;
      gap: 15px;
    }

    .role-detail__all-grant {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 15px;
      border-radius: 10px;
      background: rgba(85, 112, 241, 0.08);
      color: var(--paragraphColor);
      font-size: 14px;

      i {
        flex-shrink: 0;
        font-size: 24px;
        line-height: 1;
        color: var(--heraBlueColor);
      }
    }

    .role-detail__permission-groups {
      display: grid;
      gap: 12px;
    }

    /* Each group reads as its own tile so a long custom grant scans by section
       instead of as one undifferentiated chip field. */
    .role-detail__permission-group {
      display: grid;
      gap: 12px;
      padding: 15px;
      border: 1px solid #f7faff;
      border-radius: 10px;

      h6 {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        color: var(--blackColor);
      }
    }

    .role-detail__group-count {
      padding: 1px 8px;
      border-radius: 30px;
      background-color: rgba(85, 112, 241, 0.12);
      color: var(--heraBlueColor);
      font-size: 12px;
      font-weight: 600;
      line-height: 18px;
    }

    .role-detail__permission-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .role-detail__row-link {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--heraBlueColor);
      font-weight: 500;
      text-decoration: none;
      white-space: nowrap;

      &:hover,
      &:focus-visible {
        text-decoration: underline;
      }

      i {
        font-size: 16px;
        line-height: 1;
      }
    }

    :host-context(body.dark-theme) {
      .role-detail__headline h4,
      .role-detail__permission-group h6 {
        color: var(--whiteColor);
      }

      .role-detail__meta-chip {
        background-color: #1e2227;
        color: #828690;
      }

      .role-detail__permission-group {
        border-color: #1f2226;
      }

      .role-detail__all-grant {
        background: rgba(85, 112, 241, 0.16);
        color: #828690;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .role-detail__tab-body .is-refreshing {
        transition: none;
      }
    }

    @media (max-width: 991px) {
      .role-detail__actions {
        width: 100%;
        justify-content: flex-start;
      }
    }

    @media (max-width: 767px) {
      .role-detail__person {
        gap: 14px;
      }

      .role-detail__badge {
        width: 52px;
        height: 52px;
        font-size: 18px;
      }

      .role-detail__headline h4 {
        font-size: 17px;
      }

      .role-detail__tab-icon {
        display: none;
      }
    }
  `,
})
export class RoleDetailComponent {
  private readonly rolesApi = inject(RolesApiService);
  private readonly permissionsApi = inject(PermissionsApiService);
  private readonly adminsApi = inject(AdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly rolePermissionType = RolePermissionType;
  readonly rolesUpdatePermission = ROLES_UPDATE_PERMISSION;
  readonly rolesDestroyPermission = ROLES_DESTROY_PERMISSION;
  readonly superAdminRoleId = SUPER_ADMIN_ROLE_ID;
  readonly status = signal<DetailStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly role = signal<RoleDetail | null>(null);
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);
  readonly activeTab = signal<RoleDetailTab>('details');

  readonly adminsStatus = signal<AdminsStatus>('idle');
  readonly adminsErrorMessage = signal('errors.generic');
  readonly adminsPage = signal<Paginated<AdministratorListItem> | null>(null);
  private readonly adminsQuery = signal<{ page: number; per_page: number }>({
    page: 1,
    per_page: 10,
  });

  readonly canViewAdmins = computed(() =>
    this.permissions.has(this.session.admin()?.role, ADMINS_SHOW_PERMISSION),
  );
  /**
   * The role resource already carries `admins_count`; the tab badge falls back
   * to the loaded page's total once the tab has actually been fetched.
   */
  readonly adminsTotal = computed(
    () => this.adminsPage()?.pagination.total ?? this.role()?.admins_count ?? null,
  );
  readonly selectedTabIndex = computed(() =>
    this.canViewAdmins() ? TABS.indexOf(this.activeTab()) : 0,
  );
  readonly grantedCount = computed(() => {
    const currentRole = this.role();
    if (!currentRole) {
      return 0;
    }
    return currentRole.permission_type === RolePermissionType.ALL
      ? this.permissionGroups().reduce((total, group) => total + group.permissions.length, 0)
      : (currentRole.permissions?.length ?? 0);
  });
  readonly customPermissionLabels = computed(() => {
    const currentRole = this.role();
    if (!currentRole?.permissions) {
      return [];
    }
    const labels = toPermissionLabelMap(this.permissionGroups());
    return currentRole.permissions.map((key) => ({ key, label: labels.get(key) ?? key }));
  });
  readonly groupedCustomPermissions = computed(() => {
    const currentRole = this.role();
    const keys = new Set<string>(currentRole?.permissions ?? []);
    if (keys.size === 0) {
      return [];
    }

    const groups = this.permissionGroups();
    const grouped = groups
      .map((group) => ({
        label: group.label,
        permissions: group.permissions
          .filter((permission) => keys.has(String(permission.key)))
          .map((permission) => ({ key: permission.key, label: permission.label })),
      }))
      .filter((group) => group.permissions.length > 0);

    const known = new Set(grouped.flatMap((group) => group.permissions.map((item) => String(item.key))));
    const unknown = [...keys]
      .filter((key) => !known.has(key))
      .map((key) => ({ key, label: key }));
    if (unknown.length > 0) {
      grouped.push({
        label: this.i18n.instant('roles.form.permissions.unknownGroup'),
        permissions: unknown,
      });
    }

    return grouped;
  });
  readonly permissionTypeLabels = computed<Readonly<Record<RolePermissionType, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      [RolePermissionType.ALL]: this.i18n.instant('roles.permissionType.all'),
      [RolePermissionType.CUSTOM]: this.i18n.instant('roles.permissionType.custom'),
    };
  });
  readonly permissionLabelMap = computed<Readonly<Record<string, string>>>(() => {
    const labels = toPermissionLabelMap(this.permissionGroups());
    return Object.fromEntries(labels);
  });
  readonly activeLabels = computed<Readonly<Record<0 | 1, string>>>(() => {
    this.i18n.catalogueVersion();
    return {
      0: this.i18n.instant('admins.status.inactive'),
      1: this.i18n.instant('admins.status.active'),
    };
  });
  readonly adminColumns = computed<readonly DataTableColumn<AdministratorListItem>[]>(() => {
    this.i18n.catalogueVersion();
    return [
      // Every list leads with the record id — see admin-list for the rationale.
      { key: 'id', header: this.i18n.instant('table.columns.id') },
      {
        key: 'identity',
        header: this.i18n.instant('admins.list.columns.identity'),
        cell: (admin) => `${admin.name} (${admin.username})`,
      },
      { key: 'email', header: this.i18n.instant('admins.list.columns.email') },
      { key: 'phone', header: this.i18n.instant('admins.list.columns.phone') },
      {
        key: 'is_active',
        header: this.i18n.instant('admins.list.columns.active'),
        cell: (admin) => this.activeLabels()[admin.is_active],
      },
      { key: 'actions', header: this.i18n.instant('admins.list.actions') },
    ];
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.adminsPage.set(null);
      this.adminsStatus.set('idle');
      this.reload();

      // Moving between two roles keeps the query string, so queryParamMap does
      // not re-emit — refetch here or the admins tab would keep the old role's
      // (just-cleared) page.
      if (this.activeTab() === 'admins' && this.canViewAdmins()) {
        this.loadAdmins();
      }
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.activeTab.set(readTab(params.get('tab')));
      this.adminsQuery.set({
        page: positiveInteger(params.get('page')) ?? 1,
        per_page: positiveInteger(params.get('per_page')) ?? 10,
      });

      if (this.activeTab() === 'admins' && this.canViewAdmins()) {
        this.loadAdmins();
      }
    });
  }

  reload(): void {
    const id = numericId(this.route.snapshot.paramMap.get('id'));
    if (id === null) {
      this.status.set('not-found');
      return;
    }

    this.status.set('loading');
    this.permissionsApi
      .catalogue()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (groups) => this.permissionGroups.set(groups),
        error: () => {
          this.permissionGroups.set([]);
          this.toast.error('roles.detail.permissions.catalogueFailed');
        },
      });

    this.rolesApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (role) => {
          if (!role) {
            this.status.set('not-found');
            return;
          }
          this.role.set(role);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  /** Reflects the tab into `?tab=`, resetting the admin pager on every switch. */
  selectTab(index: number): void {
    const tab = TABS[index] ?? 'details';
    if (tab === this.activeTab()) {
      return;
    }

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        tab: tab === 'details' ? null : tab,
        page: null,
        per_page: null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  applyAdminsPage(event: { page: number; per_page: number }): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: event.page, per_page: event.per_page },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  reloadAdmins(): void {
    this.loadAdmins();
  }

  /** Hands off to the admins list with the same role filter already applied. */
  goToFilteredAdmins(): void {
    const id = this.role()?.id;
    void this.router.navigate(['/admins'], {
      queryParams: id === undefined ? {} : { roleId: id },
    });
  }

  confirmDelete(role: RoleDetail): void {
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
          void this.router.navigate(['/roles']);
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.toast.error(error.message);
        },
      });
  }

  backToList(): void {
    void this.router.navigate(['/roles']);
  }

  initials(name: string): string {
    return personInitials(name);
  }

  permissionTypeLabel(role: RoleDetail): string {
    return this.permissionTypeLabels()[role.permission_type];
  }

  /**
   * `GET /admins?roleId=` — the admins index filter (`AdminsFilter::roleId`),
   * server-side paginated like every other list in the app.
   */
  private loadAdmins(): void {
    const roleId = numericId(this.route.snapshot.paramMap.get('id'));
    if (roleId === null) {
      return;
    }

    const { page, per_page } = this.adminsQuery();
    this.adminsStatus.set('loading');
    this.adminsApi
      .list({ roleId, page, per_page })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.adminsPage.set(result ?? emptyPaginated<AdministratorListItem>({ page, per_page }));
          this.adminsStatus.set('ready');
        },
        error: (error: ApiError) => {
          this.adminsErrorMessage.set(error.message || 'errors.generic');
          this.adminsStatus.set('error');
        },
      });
  }
}

function readTab(value: string | null): RoleDetailTab {
  return TABS.includes(value as RoleDetailTab) ? (value as RoleDetailTab) : 'details';
}

function positiveInteger(value: string | null): number | undefined {
  if (value === null) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function numericId(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function toPermissionLabelMap(groups: readonly PermissionGroupView[]): ReadonlyMap<string, string> {
  const labels = new Map<string, string>();
  groups.forEach((group) => {
    group.permissions.forEach((permission) => labels.set(permission.key, permission.label));
  });
  return labels;
}
