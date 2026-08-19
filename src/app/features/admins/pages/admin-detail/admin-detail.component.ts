import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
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
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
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
    MatCardModule,
    MatSlideToggleModule,
    HasPermissionDirective,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatusChipComponent,
    UserInfoComponent,
  ],
  template: `
    <!-- pages/profile card composition: a header card carrying the products-
         customers .user-info identity block plus the record-level actions, then
         definition rows in the Tagus personal-info list style. -->
    <mat-card class="mb-25 tagus-card">
      <mat-card-header class="admin-detail__header">
        <app-user-info
          [name]="admin()?.name ?? ('admins.detail.title' | translate)"
          [subtitle]="admin()?.username ?? ('admins.detail.subtitle' | translate)"
          [imageUrl]="admin()?.image_url ?? null"
        >
          @if (admin(); as currentAdmin) {
            <app-status-chip
              [value]="currentAdmin.is_active"
              [labelMap]="activeLabels()"
              class="admin-detail__chip"
            />
            <app-status-chip
              [value]="currentAdmin.blocked"
              [labelMap]="blockedLabels()"
              [variant]="currentAdmin.blocked === 1 ? 'danger' : 'neutral'"
              class="admin-detail__chip"
            />
          }
        </app-user-info>

        @if (admin(); as currentAdmin) {
          <div class="d-flex align-items-center flex-wrap admin-detail__actions">
            <a
              *appHasPermission="adminsUpdatePermission"
              [attr.data-testid]="'edit-admin-' + currentAdmin.id"
              mat-flat-button
              class="gray"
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
              mat-flat-button
              class="gray"
              type="button"
              (click)="confirmReactivate(currentAdmin)"
            >
              {{ 'admins.actions.reactivate' | translate }}
            </button>
            <mat-slide-toggle
              *appHasPermission="adminsUpdatePermission"
              [attr.data-testid]="'toggle-admin-status-' + currentAdmin.id"
              [checked]="currentAdmin.is_active === 1"
              [ariaLabel]="'admins.actions.toggleStatus' | translate"
              (click)="confirmToggleStatus(currentAdmin, $event)"
            >
              {{ 'admins.actions.toggleStatus' | translate }}:
              {{ activeStateLabel(currentAdmin) }}
            </mat-slide-toggle>
          </div>
        }
      </mat-card-header>

      <mat-card-content>
        @if (status() === 'loading') {
          <app-loading-block [label]="'admins.detail.loading' | translate" />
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
          <!-- personal-info .list rows: bold label, muted value, hairline
               separators that swap with the dark surface. -->
          <dl class="tagus-dl">
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'admins.detail.fields.email' | translate }}:</dt>
              <dd class="gray-color mb-0">{{ currentAdmin.email }}</dd>
            </div>
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'admins.detail.fields.phone' | translate }}:</dt>
              <dd class="gray-color mb-0">
                <!-- Strictly LTR value: isolate it so the leading "+" cannot be
                     reordered to the end by the RTL paragraph direction. -->
                <bdi dir="ltr">{{ currentAdmin.phone }}</bdi>
              </dd>
            </div>
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'admins.detail.fields.role' | translate }}:</dt>
              <dd class="gray-color mb-0">{{ currentAdmin.role.name }}</dd>
            </div>
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'admins.detail.fields.birthDate' | translate }}:</dt>
              <dd class="gray-color mb-0">
                <!-- Date-only ISO strings denote UTC midnight; pin the zone so
                     the calendar day never shifts for local time. -->
                @if (currentAdmin.birth_date; as birthDate) {
                  {{ birthDate | date: 'mediumDate' : 'UTC' }}
                } @else {
                  {{ 'admins.detail.emptyValue' | translate }}
                }
              </dd>
            </div>
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'admins.detail.fields.active' | translate }}:</dt>
              <dd class="mb-0">
                <app-status-chip [value]="currentAdmin.is_active" [labelMap]="activeLabels()" />
              </dd>
            </div>
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'admins.detail.fields.blocked' | translate }}:</dt>
              <dd class="mb-0">
                <app-status-chip
                  [value]="currentAdmin.blocked"
                  [labelMap]="blockedLabels()"
                  [variant]="currentAdmin.blocked === 1 ? 'danger' : 'neutral'"
                />
              </dd>
            </div>
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'admins.detail.fields.createdAt' | translate }}:</dt>
              <dd class="gray-color mb-0">{{ currentAdmin.created_at | date: 'medium' }}</dd>
            </div>
            <div class="d-flex justify-content-space-between">
              <dt class="fw-semibold">{{ 'admins.detail.fields.updatedAt' | translate }}:</dt>
              <dd class="gray-color mb-0">{{ currentAdmin.updated_at | date: 'medium' }}</dd>
            </div>
          </dl>

          <section class="admin-detail__history">
            <h5 class="fw-semibold mb-0">{{ 'admins.detail.signIn.title' | translate }}</h5>
            <dl class="tagus-dl">
              <div class="d-flex justify-content-space-between">
                <dt class="fw-semibold">{{ 'admins.detail.signIn.lastLogin' | translate }}:</dt>
                <dd class="gray-color mb-0">
                  @if (currentAdmin.last_login_at; as lastLoginAt) {
                    {{ lastLoginAt | date: 'medium' }}
                  } @else {
                    {{ 'admins.detail.emptyValue' | translate }}
                  }
                </dd>
              </div>
              <div class="d-flex justify-content-space-between">
                <dt class="fw-semibold">{{ 'admins.detail.signIn.loginAttempts' | translate }}:</dt>
                <dd class="gray-color mb-0">{{ currentAdmin.login_attempts }}</dd>
              </div>
              <div class="d-flex justify-content-space-between">
                <dt class="fw-semibold">
                  {{ 'admins.detail.signIn.lastFailedLogin' | translate }}:
                </dt>
                <dd class="gray-color mb-0">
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
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .admin-detail__header {
      align-items: flex-start;
    }

    .admin-detail__chip {
      margin-inline-start: 4px;
    }

    .admin-detail__actions {
      gap: 10px;
    }

    .admin-detail__history {
      display: grid;
      gap: 12px;
      margin-block-start: 25px;
    }

    @media (max-width: 767px) {
      .admin-detail__header {
        display: grid;
        justify-content: stretch;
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
