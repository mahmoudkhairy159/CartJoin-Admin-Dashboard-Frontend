import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, filter, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Administrator } from '@domain/models/admin.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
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
    DatePipe,
    TranslatePipe,
    MatCardModule,
    MatSlideToggleModule,
    ActionButtonComponent,
    HasPermissionDirective,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatusChipComponent,
    UserInfoComponent,
  ],
  template: `
    @if (status() === 'loading') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-loading-block [label]="'admins.detail.loading' | translate" />
        </mat-card-content>
      </mat-card>
    } @else if (status() === 'not-found') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-not-found-state
            [title]="'admins.detail.notFound.title' | translate"
            [description]="'admins.detail.notFound.description' | translate"
            [actionLabel]="'admins.actions.backToList' | translate"
            (action)="backToList()"
          />
        </mat-card-content>
      </mat-card>
    } @else if (status() === 'error') {
      <mat-card class="mb-25 tagus-card">
        <mat-card-content>
          <app-error-state
            [title]="'admins.detail.error.title' | translate"
            [message]="errorMessage() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="reload()"
          />
        </mat-card-content>
      </mat-card>
    } @else if (admin(); as currentAdmin) {
      <!-- Tagus pages/profile card recipe: border-bottom h5 header on every
           card. Identity row pairs products-customers .user-info with a
           toolbar of shared app-action-button controls (secondary Edit,
           danger Deactivate/Delete). -->
      <mat-card class="mb-25 tagus-card admin-detail__identity-card">
        <mat-card-header class="border-bottom">
          <h5 class="mb-0">{{ 'admins.detail.title' | translate }}</h5>
        </mat-card-header>
        <mat-card-content>
          <div class="admin-detail__identity">
            <div class="admin-detail__person">
              <app-user-info
                [name]="currentAdmin.name"
                [subtitle]="currentAdmin.username"
                [imageUrl]="currentAdmin.image_url"
              >
                <span class="admin-detail__chips">
                  <app-status-chip
                    [value]="currentAdmin.is_active"
                    [labelMap]="activeLabels()"
                  />
                  <app-status-chip
                    [value]="currentAdmin.blocked"
                    [labelMap]="blockedLabels()"
                    [variant]="currentAdmin.blocked === 1 ? 'danger' : 'neutral'"
                  />
                </span>
              </app-user-info>
            </div>

            <div class="admin-detail__actions">
              <div
                *appHasPermission="adminsUpdatePermission"
                class="admin-detail__status"
              >
                <mat-slide-toggle
                  [attr.data-testid]="'toggle-admin-status-' + currentAdmin.id"
                  [checked]="currentAdmin.is_active === 1"
                  [ariaLabel]="'admins.actions.toggleStatus' | translate"
                  (click)="confirmToggleStatus(currentAdmin, $event)"
                />
                <span class="admin-detail__status-label" aria-hidden="true">
                  {{ activeStateLabel(currentAdmin) }}
                </span>
              </div>

              <div class="admin-detail__actions-group">
                <app-action-button
                  *appHasPermission="adminsUpdatePermission"
                  variant="secondary"
                  icon="ri-pencil-line"
                  [testId]="'edit-admin-' + currentAdmin.id"
                  [routerLink]="['/admins', currentAdmin.id, 'edit']"
                >
                  {{ 'admins.actions.edit' | translate }}
                </app-action-button>
                @if (currentAdmin.is_active === 1) {
                  <app-action-button
                    *appHasPermission="adminsDeactivatePermission"
                    variant="danger"
                    icon="ri-user-forbid-line"
                    [testId]="'deactivate-admin-' + currentAdmin.id"
                    (clicked)="confirmDeactivate(currentAdmin)"
                  >
                    {{ 'admins.actions.deactivate' | translate }}
                  </app-action-button>
                } @else {
                  <app-action-button
                    *appHasPermission="adminsReactivatePermission"
                    variant="secondary"
                    icon="ri-user-follow-line"
                    [testId]="'reactivate-admin-' + currentAdmin.id"
                    (clicked)="confirmReactivate(currentAdmin)"
                  >
                    {{ 'admins.actions.reactivate' | translate }}
                  </app-action-button>
                }
                <app-action-button
                  *appHasPermission="adminsDestroyPermission"
                  variant="danger"
                  icon="ri-delete-bin-line"
                  [testId]="'delete-admin-' + currentAdmin.id"
                  (clicked)="confirmDelete(currentAdmin)"
                >
                  {{ 'admins.actions.delete' | translate }}
                </app-action-button>
              </div>
            </div>
          </div>
        </mat-card-content>
      </mat-card>

      <!-- Member-profile grid: personal-information list beside the larger
           activity column. -->
      <div class="row">
        <div class="col-xxl-5 col-md-12">
          <!-- mp-personal-info list: bold label, muted value, hairline
               separators that swap with the dark surface (tagus-dl). -->
          <mat-card class="mb-25 tagus-card">
            <mat-card-header class="border-bottom">
              <h5 class="mb-0">{{ 'admins.detail.personalInfo' | translate }}</h5>
            </mat-card-header>
            <mat-card-content>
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
                  <dt class="fw-semibold">{{ 'admins.detail.fields.createdAt' | translate }}:</dt>
                  <dd class="gray-color mb-0">{{ currentAdmin.created_at | date: 'medium' }}</dd>
                </div>
                <div class="d-flex justify-content-space-between">
                  <dt class="fw-semibold">{{ 'admins.detail.fields.updatedAt' | translate }}:</dt>
                  <dd class="gray-color mb-0">{{ currentAdmin.updated_at | date: 'medium' }}</dd>
                </div>
              </dl>
            </mat-card-content>
          </mat-card>
        </div>

        <div class="col-xxl-7 col-md-12">
          <!-- mp-activity-timeline: icon-led rows with hairline separators. -->
          <mat-card class="mb-25 tagus-card">
            <mat-card-header class="border-bottom">
              <h5 class="mb-0">{{ 'admins.detail.signIn.title' | translate }}</h5>
            </mat-card-header>
            <mat-card-content>
              <ul class="admin-detail__timeline ps-0 mb-0">
                <li class="admin-detail__event">
                  <span class="admin-detail__event-icon" aria-hidden="true">
                    <i class="ri-login-circle-line"></i>
                  </span>
                  <div>
                    <span class="fw-semibold d-block">{{ 'admins.detail.signIn.lastLogin' | translate }}</span>
                    @if (currentAdmin.last_login_at; as lastLoginAt) {
                      <span class="muted-color d-block">{{ lastLoginAt | date: 'medium' }}</span>
                    } @else {
                      <span class="muted-color d-block">{{ 'admins.detail.emptyValue' | translate }}</span>
                    }
                  </div>
                </li>
                <li class="admin-detail__event">
                  <span class="admin-detail__event-icon" aria-hidden="true">
                    <i class="ri-error-warning-line"></i>
                  </span>
                  <div>
                    <span class="fw-semibold d-block">{{ 'admins.detail.signIn.loginAttempts' | translate }}</span>
                    <span class="muted-color d-block">{{ currentAdmin.login_attempts }}</span>
                  </div>
                </li>
                <li class="admin-detail__event">
                  <span class="admin-detail__event-icon" aria-hidden="true">
                    <i class="ri-close-circle-line"></i>
                  </span>
                  <div>
                    <span class="fw-semibold d-block">
                      {{ 'admins.detail.signIn.lastFailedLogin' | translate }}
                    </span>
                    @if (currentAdmin.last_failed_login_at; as lastFailedLoginAt) {
                      <span class="muted-color d-block">{{ lastFailedLoginAt | date: 'medium' }}</span>
                    } @else {
                      <span class="muted-color d-block">{{ 'admins.detail.emptyValue' | translate }}</span>
                    }
                  </div>
                </li>
              </ul>
            </mat-card-content>
          </mat-card>
        </div>
      </div>
    }
  `,
  styles: `
    .admin-detail__identity {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .admin-detail__person {
      min-width: 0;
      flex: 1 1 280px;
    }

    .admin-detail__chips {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-inline-start: 8px;
      vertical-align: middle;
    }

    .admin-detail__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      flex: 0 1 auto;
    }

    /* Compact status control — chips already show Active/Blocked; toggle is
       the control, label is a short state word only. */
    .admin-detail__status {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      min-height: 38px;
      padding-inline: 12px;
      border: 1px solid #b1b5c3;
      border-radius: 8px;
      background-color: var(--whiteColor);
    }

    .admin-detail__status-label {
      color: var(--paragraphColor);
      font-size: 13px;
      font-weight: 500;
      line-height: 1;
      white-space: nowrap;
    }

    .admin-detail__actions-group {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    /* Activity timeline (mp-activity-timeline / product-details info tile
       icon): hera-blue circle beside a two-line fact, hairline separators. */
    .admin-detail__timeline {
      list-style-type: none;
      margin: 0;
    }

    .admin-detail__event {
      display: flex;
      align-items: center;
      column-gap: 15px;
      padding-block: 13px;
      border-block-end: 1px solid #f7faff;

      &:first-child {
        padding-block-start: 0;
      }

      &:last-child {
        border-block-end: none;
        padding-block-end: 0;
      }
    }

    .admin-detail__event-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background-color: var(--heraBlueColor);
      color: var(--whiteColor);

      i {
        font-size: 20px;
        line-height: 1;
      }
    }

    :host-context(body.dark-theme) .admin-detail__status {
      background-color: #1e2227;
      border-color: rgba(255, 255, 255, 0.1);
    }

    :host-context(body.dark-theme) .admin-detail__status-label {
      color: #828690;
    }

    :host-context(body.dark-theme) .admin-detail__event {
      border-block-end-color: #1f2226;
    }

    @media (max-width: 991px) {
      .admin-detail__actions {
        width: 100%;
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
