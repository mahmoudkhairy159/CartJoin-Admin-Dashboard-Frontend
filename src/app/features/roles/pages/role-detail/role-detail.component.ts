import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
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
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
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
    HasPermissionDirective,
    ErrorStateComponent,
    NotFoundStateComponent,
  ],
  template: `
    <section class="app-panel tagus-card role-detail">
      <header class="role-detail__header">
        <div>
          <h1>{{ role()?.name ?? ('roles.detail.title' | translate) }}</h1>
          <p class="app-muted">{{ 'roles.detail.subtitle' | translate }}</p>
        </div>

        @if (role(); as currentRole) {
          <div class="role-detail__actions">
            <a
              *appHasPermission="rolesUpdatePermission"
              [attr.data-testid]="'edit-role-' + currentRole.id"
              mat-stroked-button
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
      </header>

      <div class="app-panel__body">
        @if (status() === 'loading') {
          <p class="role-detail__loading" role="status">{{ 'roles.detail.loading' | translate }}</p>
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
          <dl class="role-detail__summary">
            <div>
              <dt>{{ 'roles.detail.fields.name' | translate }}</dt>
              <dd>{{ currentRole.name }}</dd>
            </div>
            <div>
              <dt>{{ 'roles.detail.fields.description' | translate }}</dt>
              <dd>{{ currentRole.description ?? ('roles.detail.noDescription' | translate) }}</dd>
            </div>
            <div>
              <dt>{{ 'roles.detail.fields.permissionType' | translate }}</dt>
              <dd>{{ permissionTypeLabel(currentRole.permission_type) | translate }}</dd>
            </div>
            <div>
              <dt>{{ 'roles.detail.fields.adminsCount' | translate }}</dt>
              <dd>{{ currentRole.admins_count ?? 0 }}</dd>
            </div>
          </dl>

          <section class="role-detail__permissions">
            <h2>{{ 'roles.detail.permissions.title' | translate }}</h2>
            @if (currentRole.permission_type === rolePermissionType.ALL) {
              <p>{{ 'roles.detail.permissions.all' | translate }}</p>
            } @else if (customPermissionLabels().length > 0) {
              <ul>
                @for (permission of customPermissionLabels(); track permission) {
                  <li>{{ permission }}</li>
                }
              </ul>
            } @else {
              <p>{{ 'roles.detail.permissions.empty' | translate }}</p>
            }
          </section>
        }
      </div>
    </section>
  `,
  styles: `
    .role-detail__header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--app-space-4);
      padding: var(--app-space-5) var(--app-space-6);
      border-block-end: 1px solid var(--app-color-border);
    }

    h1,
    h2 {
      margin: 0;
    }

    h1 {
      font-size: 1.25rem;
      font-weight: 700;
    }

    .role-detail__header p {
      margin: 6px 0 0;
    }

    .role-detail__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--app-space-2);
    }

    .role-detail__summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: var(--app-space-4);
      margin: 0;
    }

    .role-detail__summary div,
    .role-detail__permissions {
      padding: var(--app-space-4);
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-sm);
    }

    dt {
      color: var(--app-color-muted);
      font-size: 0.8125rem;
      font-weight: 700;
      text-transform: uppercase;
    }

    dd {
      margin: var(--app-space-2) 0 0;
      overflow-wrap: anywhere;
    }

    .role-detail__permissions {
      display: grid;
      gap: var(--app-space-3);
      margin-block-start: var(--app-space-5);
    }

    ul {
      display: grid;
      gap: var(--app-space-2);
      margin: 0;
      padding-inline-start: var(--app-space-5);
    }

    .role-detail__loading {
      margin: 0;
      padding: var(--app-space-8);
      text-align: center;
      color: var(--app-color-muted);
    }

    @media (max-width: 767px) {
      .role-detail__header {
        display: grid;
      }

      .role-detail__actions {
        justify-content: flex-start;
      }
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
    const labels = permissionLabelMap(this.permissionGroups());
    return currentRole.permissions.map((key) => labels.get(key) ?? key);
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
      .subscribe({ next: (groups) => this.permissionGroups.set(groups), error: () => undefined });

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

  permissionTypeLabel(value: RolePermissionType): string {
    return value === RolePermissionType.ALL
      ? 'roles.permissionType.all'
      : 'roles.permissionType.custom';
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

function permissionLabelMap(groups: readonly PermissionGroupView[]): ReadonlyMap<string, string> {
  const labels = new Map<string, string>();
  groups.forEach((group) => {
    group.permissions.forEach((permission) => labels.set(permission.key, permission.label));
  });
  return labels;
}
