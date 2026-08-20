import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { RoleDetail } from '@domain/models/role.model';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { RolesApiService } from '../../services/roles-api.service';

const ROLES_UPDATE_PERMISSION = 'roles.update' satisfies PermissionKey;
const ROLES_DESTROY_PERMISSION = 'roles.destroy' satisfies PermissionKey;
const SUPER_ADMIN_ROLE_ID = 1;

type DetailStatus = 'loading' | 'ready' | 'error' | 'not-found';

@Component({
  selector: 'app-role-detail',
  standalone: true,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    HasPermissionDirective,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatusChipComponent,
  ],
  template: `
    <!-- pages/profile card composition: a header card naming the record and
         carrying the record-level actions, then definition rows in the Tagus
         personal-info list style. -->
    <mat-card class="mb-25 tagus-card">
      <mat-card-header>
        <h5 class="mb-0">
          {{ role()?.name ?? ('roles.detail.title' | translate) }}
          @if (role(); as currentRole) {
            <app-status-chip
              [value]="currentRole.permission_type"
              [labelMap]="permissionTypeLabels()"
            />
          }
        </h5>

        @if (role(); as currentRole) {
          <div class="d-flex align-items-center flex-wrap role-detail__actions">
            <a
              *appHasPermission="rolesUpdatePermission"
              [attr.data-testid]="'edit-role-' + currentRole.id"
              mat-flat-button
              class="gray"
              [routerLink]="['/roles', currentRole.id, 'edit']"
            >
              {{ 'roles.actions.edit' | translate }}
            </a>
            @if (currentRole.id !== superAdminRoleId) {
              <button
                *appHasPermission="rolesDestroyPermission"
                [attr.data-testid]="'delete-role-' + currentRole.id"
                mat-flat-button
                color="warn"
                type="button"
                (click)="confirmDelete(currentRole)"
              >
                {{ 'roles.actions.delete' | translate }}
              </button>
            }
          </div>
        }
      </mat-card-header>

      <mat-card-content>
        @if (status() === 'loading') {
          <app-loading-block [label]="'roles.detail.loading' | translate" />
        } @else if (status() === 'not-found') {
          <app-not-found-state
            [title]="'roles.detail.notFound.title' | translate"
            [description]="'roles.detail.notFound.description' | translate"
            [actionLabel]="'roles.actions.backToList' | translate"
            (action)="backToList()"
          />
        } @else if (status() === 'error') {
          <app-error-state
            [title]="'roles.detail.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="reload()"
          />
        } @else if (role(); as currentRole) {
          <!-- personal-info .list rows: bold label, muted value, hairline
               separators that swap with the dark surface. -->
          <dl class="tagus-dl">
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'roles.detail.fields.name' | translate }}:</dt>
              <dd class="gray-color mb-0">{{ currentRole.name }}</dd>
            </div>
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'roles.detail.fields.description' | translate }}:</dt>
              <dd class="gray-color mb-0">
                {{ currentRole.description ?? ('roles.detail.noDescription' | translate) }}
              </dd>
            </div>
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'roles.detail.fields.adminsCount' | translate }}:</dt>
              <dd class="gray-color mb-0">{{ currentRole.admins_count ?? 0 }}</dd>
            </div>
          </dl>

          <section class="role-detail__permissions">
            <h5 class="fw-semibold mb-0">{{ 'roles.detail.permissions.title' | translate }}</h5>
            @if (currentRole.permission_type === rolePermissionType.ALL) {
              <p class="muted-color">{{ 'roles.detail.permissions.all' | translate }}</p>
            } @else if (groupedCustomPermissions().length > 0) {
              <div class="role-detail__permission-groups">
                @for (group of groupedCustomPermissions(); track group.label) {
                  <section class="role-detail__permission-group">
                    <h6 class="fw-semibold mb-8">{{ group.label }}</h6>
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
              <p class="muted-color">{{ 'roles.detail.permissions.empty' | translate }}</p>
            }
          </section>
        }
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .role-detail__actions {
      gap: 10px;
    }

    .role-detail__permissions {
      display: grid;
      gap: 12px;
      margin-block-start: 25px;
    }

    .role-detail__permissions p {
      margin: 0;
    }

    .role-detail__permission-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .role-detail__permission-groups {
      display: grid;
      gap: 16px;
    }

    .role-detail__permission-group h6 {
      margin: 0;
      color: var(--paragraphColor);
    }
  `,
})
export class RoleDetailComponent {
  private readonly rolesApi = inject(RolesApiService);
  private readonly permissionsApi = inject(PermissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly rolePermissionType = RolePermissionType;
  readonly rolesUpdatePermission = ROLES_UPDATE_PERMISSION;
  readonly rolesDestroyPermission = ROLES_DESTROY_PERMISSION;
  readonly superAdminRoleId = SUPER_ADMIN_ROLE_ID;
  readonly status = signal<DetailStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly role = signal<RoleDetail | null>(null);
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);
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

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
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
