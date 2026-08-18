import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Administrator } from '@domain/models/admin.model';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { AdminsApiService } from '../../services/admins-api.service';

const ADMINS_UPDATE_PERMISSION = 'admins.update' satisfies PermissionKey;
const ADMINS_DESTROY_PERMISSION = 'admins.destroy' satisfies PermissionKey;
const ADMINS_DEACTIVATE_PERMISSION = 'admins.deactivate' satisfies PermissionKey;
const ADMINS_REACTIVATE_PERMISSION = 'admins.reactivate' satisfies PermissionKey;

type DetailStatus = 'loading' | 'ready' | 'error' | 'not-found';

@Component({
  selector: 'app-admin-detail',
  standalone: true,
  imports: [
    RouterLink,
    DatePipe,
    TranslatePipe,
    MatButtonModule,
    HasPermissionDirective,
    ErrorStateComponent,
    NotFoundStateComponent,
    StatusChipComponent,
  ],
  template: `
    <section class="app-panel tagus-card admin-detail">
      <header class="admin-detail__header">
        <span class="admin-detail__identity">
          @if (admin()?.image_url; as imageUrl) {
            <img [src]="imageUrl" alt="" />
          } @else {
            <span class="admin-detail__avatar" aria-hidden="true">{{
              initials(admin()?.name ?? '')
            }}</span>
          }
          <span>
            <h1>{{ admin()?.name ?? ('admins.detail.title' | translate) }}</h1>
            <p class="app-muted">
              {{ admin()?.username ?? ('admins.detail.subtitle' | translate) }}
            </p>
          </span>
        </span>

        @if (admin(); as currentAdmin) {
          <div class="admin-detail__actions">
            <a
              *appHasPermission="adminsUpdatePermission"
              [attr.data-testid]="'edit-admin-' + currentAdmin.id"
              mat-stroked-button
              [routerLink]="['/admins', currentAdmin.id, 'edit']"
            >
              {{ 'admins.actions.edit' | translate }}
            </a>
            <button
              *appHasPermission="adminsDestroyPermission"
              [attr.data-testid]="'delete-admin-' + currentAdmin.id"
              mat-flat-button
              color="warn"
              type="button"
              (click)="confirmDelete(currentAdmin)"
            >
              {{ 'admins.actions.delete' | translate }}
            </button>
            <button
              *appHasPermission="adminsDeactivatePermission"
              [attr.data-testid]="'deactivate-admin-' + currentAdmin.id"
              mat-flat-button
              color="warn"
              type="button"
              (click)="confirmDeactivate(currentAdmin)"
            >
              {{ 'admins.actions.deactivate' | translate }}
            </button>
            <button
              *appHasPermission="adminsReactivatePermission"
              [attr.data-testid]="'reactivate-admin-' + currentAdmin.id"
              mat-stroked-button
              type="button"
              (click)="confirmReactivate(currentAdmin)"
            >
              {{ 'admins.actions.reactivate' | translate }}
            </button>
            <label
              *appHasPermission="adminsUpdatePermission"
              class="admin-detail__status-toggle"
              [attr.data-testid]="'toggle-admin-status-' + currentAdmin.id"
            >
              <input
                type="checkbox"
                role="switch"
                [checked]="currentAdmin.is_active === 1"
                [attr.aria-label]="'admins.actions.toggleStatus' | translate"
                (click)="confirmToggleStatus(currentAdmin, $event)"
              />
              <span class="admin-detail__switch-track" aria-hidden="true">
                <span class="admin-detail__switch-thumb"></span>
              </span>
              <span>
                {{ 'admins.actions.toggleStatus' | translate }}:
                {{ activeStateLabel(currentAdmin) }}
              </span>
            </label>
          </div>
        }
      </header>

      <div class="app-panel__body">
        @if (status() === 'loading') {
          <p class="admin-detail__loading" role="status">
            {{ 'admins.detail.loading' | translate }}
          </p>
        } @else if (status() === 'not-found') {
          <app-not-found-state
            [title]="'admins.detail.notFound.title' | translate"
            [description]="'admins.detail.notFound.description' | translate"
            [actionLabel]="'admins.actions.backToList' | translate"
            (action)="backToList()"
          />
        } @else if (status() === 'error') {
          <app-error-state
            [title]="'admins.detail.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="reload()"
          />
        } @else if (admin(); as currentAdmin) {
          <dl class="admin-detail__summary">
            <div>
              <dt>{{ 'admins.detail.fields.email' | translate }}</dt>
              <dd>{{ currentAdmin.email }}</dd>
            </div>
            <div>
              <dt>{{ 'admins.detail.fields.phone' | translate }}</dt>
              <dd>
                <!-- Strictly LTR value: isolate it so the leading "+" cannot be
                     reordered to the end by the RTL paragraph direction. -->
                <bdi dir="ltr">{{ currentAdmin.phone }}</bdi>
              </dd>
            </div>
            <div>
              <dt>{{ 'admins.detail.fields.role' | translate }}</dt>
              <dd>{{ currentAdmin.role.name }}</dd>
            </div>
            <div>
              <dt>{{ 'admins.detail.fields.birthDate' | translate }}</dt>
              <dd>
                <!-- Date-only ISO strings denote UTC midnight; pin the zone so
                     the calendar day never shifts for local time. -->
                @if (currentAdmin.birth_date; as birthDate) {
                  {{ birthDate | date: 'mediumDate' : 'UTC' }}
                } @else {
                  {{ 'admins.detail.emptyValue' | translate }}
                }
              </dd>
            </div>
            <div>
              <dt>{{ 'admins.detail.fields.active' | translate }}</dt>
              <dd>
                <app-status-chip [value]="currentAdmin.is_active" [labelMap]="activeLabels()" />
              </dd>
            </div>
            <div>
              <dt>{{ 'admins.detail.fields.blocked' | translate }}</dt>
              <dd>
                <app-status-chip [value]="currentAdmin.blocked" [labelMap]="blockedLabels()" />
              </dd>
            </div>
            <div>
              <dt>{{ 'admins.detail.fields.createdAt' | translate }}</dt>
              <dd>{{ currentAdmin.created_at | date: 'medium' }}</dd>
            </div>
            <div>
              <dt>{{ 'admins.detail.fields.updatedAt' | translate }}</dt>
              <dd>{{ currentAdmin.updated_at | date: 'medium' }}</dd>
            </div>
          </dl>

          <section class="admin-detail__history">
            <h2>{{ 'admins.detail.signIn.title' | translate }}</h2>
            <dl class="admin-detail__summary">
              <div>
                <dt>{{ 'admins.detail.signIn.lastLogin' | translate }}</dt>
                <dd>
                  @if (currentAdmin.last_login_at; as lastLoginAt) {
                    {{ lastLoginAt | date: 'medium' }}
                  } @else {
                    {{ 'admins.detail.emptyValue' | translate }}
                  }
                </dd>
              </div>
              <div>
                <dt>{{ 'admins.detail.signIn.loginAttempts' | translate }}</dt>
                <dd>{{ currentAdmin.login_attempts }}</dd>
              </div>
              <div>
                <dt>{{ 'admins.detail.signIn.lastFailedLogin' | translate }}</dt>
                <dd>
                  @if (currentAdmin.last_failed_login_at; as lastFailedLoginAt) {
                    {{ lastFailedLoginAt | date: 'medium' }}
                  } @else {
                    {{ 'admins.detail.emptyValue' | translate }}
                  }
                </dd>
              </div>
            </dl>
          </section>
        }
      </div>
    </section>
  `,
  styles: `
    .admin-detail__header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--app-space-4);
      padding: var(--app-space-5) var(--app-space-6);
      border-block-end: 1px solid var(--app-color-border);
    }

    .admin-detail__identity,
    .admin-detail__actions {
      display: flex;
      align-items: center;
      gap: var(--app-space-3);
    }

    .admin-detail__identity img,
    .admin-detail__avatar {
      width: 64px;
      height: 64px;
      flex: 0 0 auto;
      border-radius: 50%;
    }

    .admin-detail__identity img {
      object-fit: cover;
    }

    .admin-detail__avatar {
      display: grid;
      place-items: center;
      color: var(--app-color-muted);
      background: var(--app-color-surface-muted);
      border: 1px solid var(--app-color-border);
      font-size: 1.25rem;
      font-weight: 700;
    }

    h1,
    h2 {
      margin: 0;
    }

    h1 {
      font-size: 1.25rem;
      font-weight: 700;
    }

    .admin-detail__header p {
      margin: 6px 0 0;
    }

    .admin-detail__actions {
      flex-wrap: wrap;
      justify-content: flex-end;
    }

    .admin-detail__status-toggle {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: var(--app-space-2);
      min-height: 36px;
      color: var(--app-color-heading);
      font-size: 0.875rem;
      cursor: pointer;
    }

    .admin-detail__status-toggle input {
      position: absolute;
      opacity: 0;
      pointer-events: none;
    }

    .admin-detail__switch-track {
      position: relative;
      width: 38px;
      height: 20px;
      flex: 0 0 auto;
      border-radius: 999px;
      background: var(--app-color-border);
      transition: background 160ms ease;
    }

    .admin-detail__switch-thumb {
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

    .admin-detail__status-toggle input:checked + .admin-detail__switch-track {
      background: var(--app-color-primary);
    }

    .admin-detail__status-toggle input:checked + .admin-detail__switch-track .admin-detail__switch-thumb {
      transform: translateX(18px);
    }

    .admin-detail__status-toggle input:focus-visible + .admin-detail__switch-track {
      outline: 2px solid var(--app-color-primary);
      outline-offset: 2px;
    }

    .admin-detail__summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: var(--app-space-4);
      margin: 0;
    }

    .admin-detail__summary div,
    .admin-detail__history {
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

    .admin-detail__history {
      display: grid;
      gap: var(--app-space-4);
      margin-block-start: var(--app-space-5);
    }

    .admin-detail__loading {
      margin: 0;
      padding: var(--app-space-8);
      color: var(--app-color-muted);
      text-align: center;
    }

    @media (max-width: 767px) {
      .admin-detail__header {
        display: grid;
      }

      .admin-detail__actions {
        justify-content: flex-start;
      }
    }
  `,
})
export class AdminDetailComponent {
  private readonly adminsApi = inject(AdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly adminsUpdatePermission = ADMINS_UPDATE_PERMISSION;
  readonly adminsDestroyPermission = ADMINS_DESTROY_PERMISSION;
  readonly adminsDeactivatePermission = ADMINS_DEACTIVATE_PERMISSION;
  readonly adminsReactivatePermission = ADMINS_REACTIVATE_PERMISSION;
  readonly status = signal<DetailStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly admin = signal<Administrator | null>(null);
  readonly activeLabels = computed(() => {
    this.i18n.catalogueVersion();
    return {
      1: this.i18n.instant('admins.status.active'),
      0: this.i18n.instant('admins.status.inactive'),
    };
  });
  readonly blockedLabels = computed(() => {
    this.i18n.catalogueVersion();
    return {
      1: this.i18n.instant('admins.status.blocked'),
      0: this.i18n.instant('admins.status.notBlocked'),
    };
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
    this.adminsApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (admin) => {
          if (!admin) {
            this.status.set('not-found');
            return;
          }
          this.admin.set(admin);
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

  confirmDelete(admin: Administrator): void {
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
          void this.router.navigate(['/admins']);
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

  confirmDeactivate(admin: Administrator): void {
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

  confirmReactivate(admin: Administrator): void {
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

  confirmToggleStatus(admin: Administrator, event: MouseEvent): void {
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

  backToList(): void {
    void this.router.navigate(['/admins']);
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

  activeStateLabel(admin: Administrator): string {
    return this.activeLabels()[admin.is_active];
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
          this.reload();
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
}

function numericId(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
