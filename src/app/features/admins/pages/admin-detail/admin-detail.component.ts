import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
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
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { personInitials } from '@shared/utils/person-initials';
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
    RouterLink,
    TranslatePipe,
    MatCardModule,
    MatSlideToggleModule,
    ActionButtonComponent,
    HasPermissionDirective,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatusChipComponent,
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
      <!-- Profile header, composed from Tagus primitives: the pages/profile
           welcome-box hera-blue banner, with the products-customers .user-info
           avatar lifted to overlap it, then the record actions on the white
           card body so contrast never depends on the banner. -->
      <mat-card class="mb-25 tagus-card admin-detail__hero">
        <div class="admin-detail__banner" aria-hidden="true"></div>
        <mat-card-content>
          <div class="admin-detail__identity">
            <div class="admin-detail__person">
              <span class="admin-detail__avatar">
                @if (currentAdmin.image_url; as imageUrl) {
                  <img [src]="imageUrl" alt="" />
                } @else {
                  <span class="admin-detail__initials" aria-hidden="true">{{ initials() }}</span>
                }
              </span>

              <div class="admin-detail__headline">
                <h4 class="fw-semibold mb-0">{{ currentAdmin.name }}</h4>
                <p class="muted-color admin-detail__username mb-0">
                  &commat;<bdi dir="ltr">{{ currentAdmin.username }}</bdi>
                </p>
                <div class="admin-detail__chips">
                  <app-status-chip
                    [value]="currentAdmin.is_active"
                    [labelMap]="activeLabels()"
                  />
                  <app-status-chip
                    [value]="currentAdmin.blocked"
                    [labelMap]="blockedLabels()"
                    [variant]="currentAdmin.blocked === 1 ? 'danger' : 'neutral'"
                  />
                  <span class="admin-detail__role-chip">
                    <i class="ri-shield-user-line" aria-hidden="true"></i>
                    {{ currentAdmin.role.name }}
                  </span>
                </div>
              </div>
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

      <!-- pages/profile stats row: the three sign-in facts as single-stats-box
           tiles, so the numbers carry weight instead of hiding in a list. -->
      <div class="row">
        <div class="col-xxl-4 col-md-4">
          <mat-card class="mb-25 tagus-card single-stats-box">
            <div class="d-flex align-items-center">
              <div class="icon" aria-hidden="true"><i class="ri-login-circle-line"></i></div>
              <div class="title">
                <span class="d-block gray-color">
                  {{ 'admins.detail.signIn.lastLogin' | translate }}
                </span>
                <h3>
                  @if (currentAdmin.last_login_at; as lastLoginAt) {
                    {{ lastLoginAt | date: 'mediumDate' }}
                  } @else {
                    {{ 'admins.detail.emptyValue' | translate }}
                  }
                </h3>
                @if (currentAdmin.last_login_at; as lastLoginAt) {
                  <span class="d-block muted-color admin-detail__stat-note">
                    {{ lastLoginAt | date: 'shortTime' }}
                  </span>
                }
              </div>
            </div>
          </mat-card>
        </div>
        <div class="col-xxl-4 col-md-4">
          <mat-card class="mb-25 tagus-card single-stats-box">
            <div
              class="d-flex align-items-center"
              [class.is-warning]="currentAdmin.login_attempts > 0"
            >
              <div class="icon" aria-hidden="true"><i class="ri-error-warning-line"></i></div>
              <div class="title">
                <span class="d-block gray-color">
                  {{ 'admins.detail.signIn.loginAttempts' | translate }}
                </span>
                <h3>{{ currentAdmin.login_attempts }}</h3>
              </div>
            </div>
          </mat-card>
        </div>
        <div class="col-xxl-4 col-md-4">
          <mat-card class="mb-25 tagus-card single-stats-box">
            <div class="d-flex align-items-center">
              <div class="icon" aria-hidden="true"><i class="ri-close-circle-line"></i></div>
              <div class="title">
                <span class="d-block gray-color">
                  {{ 'admins.detail.signIn.lastFailedLogin' | translate }}
                </span>
                <h3>
                  @if (currentAdmin.last_failed_login_at; as lastFailedLoginAt) {
                    {{ lastFailedLoginAt | date: 'mediumDate' }}
                  } @else {
                    {{ 'admins.detail.emptyValue' | translate }}
                  }
                </h3>
                @if (currentAdmin.last_failed_login_at; as lastFailedLoginAt) {
                  <span class="d-block muted-color admin-detail__stat-note">
                    {{ lastFailedLoginAt | date: 'shortTime' }}
                  </span>
                }
              </div>
            </div>
          </mat-card>
        </div>
      </div>

      <!-- Member-profile grid: personal-information list beside access/audit. -->
      <div class="row">
        <div class="col-xxl-6 col-md-12">
          <!-- mp-personal-info list: bold label, muted value, hairline
               separators that swap with the dark surface (tagus-dl). -->
          <mat-card class="mb-25 tagus-card">
            <mat-card-header class="border-bottom">
              <h5 class="mb-0">{{ 'admins.detail.personalInfo' | translate }}</h5>
            </mat-card-header>
            <mat-card-content>
              <dl class="tagus-dl">
                <div>
                  <dt class="fw-semibold">{{ 'admins.detail.fields.email' | translate }}</dt>
                  <dd class="gray-color">
                    <a [href]="'mailto:' + currentAdmin.email">{{ currentAdmin.email }}</a>
                  </dd>
                </div>
                <div>
                  <dt class="fw-semibold">{{ 'admins.detail.fields.phone' | translate }}</dt>
                  <dd class="gray-color">
                    <!-- Strictly LTR value: isolate it so the leading "+" cannot be
                         reordered to the end by the RTL paragraph direction. -->
                    <a [href]="'tel:' + currentAdmin.phone">
                      <bdi dir="ltr">{{ currentAdmin.phone }}</bdi>
                    </a>
                  </dd>
                </div>
                <div>
                  <dt class="fw-semibold">{{ 'admins.detail.fields.username' | translate }}</dt>
                  <dd class="gray-color"><bdi dir="ltr">{{ currentAdmin.username }}</bdi></dd>
                </div>
                <div>
                  <dt class="fw-semibold">{{ 'admins.detail.fields.birthDate' | translate }}</dt>
                  <dd class="gray-color">
                    <!-- Date-only ISO strings denote UTC midnight; pin the zone so
                         the calendar day never shifts for local time. -->
                    @if (currentAdmin.birth_date; as birthDate) {
                      {{ birthDate | date: 'mediumDate' : 'UTC' }}
                    } @else {
                      {{ 'admins.detail.emptyValue' | translate }}
                    }
                  </dd>
                </div>
              </dl>
            </mat-card-content>
          </mat-card>
        </div>

        <div class="col-xxl-6 col-md-12">
          <mat-card class="mb-25 tagus-card">
            <mat-card-header class="border-bottom">
              <h5 class="mb-0">{{ 'admins.detail.access.title' | translate }}</h5>
            </mat-card-header>
            <mat-card-content>
              <dl class="tagus-dl">
                <div>
                  <dt class="fw-semibold">{{ 'admins.detail.fields.role' | translate }}</dt>
                  <dd class="gray-color">
                    <!-- The role id travels on the admin resource, so the detail
                         page can hand off to the role without another request. -->
                    <a
                      [attr.data-testid]="'admin-role-link-' + currentAdmin.role.id"
                      [routerLink]="['/roles', currentAdmin.role.id]"
                    >
                      {{ currentAdmin.role.name }}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt class="fw-semibold">{{ 'admins.detail.fields.status' | translate }}</dt>
                  <dd class="gray-color">{{ activeStateLabel(currentAdmin) }}</dd>
                </div>
                <div>
                  <dt class="fw-semibold">{{ 'admins.detail.fields.blocked' | translate }}</dt>
                  <dd class="gray-color">{{ blockedStateLabel(currentAdmin) }}</dd>
                </div>
                <div>
                  <dt class="fw-semibold">{{ 'admins.detail.fields.createdAt' | translate }}</dt>
                  <dd class="gray-color">{{ currentAdmin.created_at | date: 'medium' }}</dd>
                </div>
                <div>
                  <dt class="fw-semibold">{{ 'admins.detail.fields.updatedAt' | translate }}</dt>
                  <dd class="gray-color">{{ currentAdmin.updated_at | date: 'medium' }}</dd>
                </div>
              </dl>
            </mat-card-content>
          </mat-card>
        </div>
      </div>
    }
  `,
  styles: `
    /* Hero — pages/profile welcome-box banner with the avatar lifted over it. */
    .admin-detail__hero {
      overflow: hidden;
    }

    .admin-detail__banner {
      height: 92px;
      background-color: var(--heraBlueColor);
      background-image: linear-gradient(
        135deg,
        var(--heraBlueColor) 0%,
        rgba(85, 112, 241, 0.72) 100%
      );
    }

    .admin-detail__identity {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
      margin-block-start: -38px;
    }

    .admin-detail__person {
      display: flex;
      align-items: flex-end;
      gap: 18px;
      min-width: 0;
      flex: 1 1 280px;
    }

    /* products-customers .user-info avatar, scaled up for the header. */
    .admin-detail__avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      width: 92px;
      height: 92px;
      border-radius: 50%;
      overflow: hidden;
      background-color: var(--heraBlueColor);
      border: 4px solid var(--whiteColor);
      box-shadow: var(--boxShadow);

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
    }

    .admin-detail__initials {
      color: var(--whiteColor);
      font-size: 30px;
      font-weight: 600;
      line-height: 1;
    }

    .admin-detail__headline {
      min-width: 0;
      padding-block-end: 4px;

      h4 {
        font-size: 20px;
        color: var(--blackColor);
        overflow-wrap: anywhere;
      }
    }

    .admin-detail__username {
      margin-block: 4px 10px;
      font-size: 13.5px;
    }

    .admin-detail__chips {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }

    /* ui-kit chip geometry, neutral surface — identifies the grant without
       competing with the two status chips beside it. */
    .admin-detail__role-chip {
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

    .admin-detail__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      flex: 0 1 auto;
      padding-block-end: 4px;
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

    /* pages/profile stats/stats.component.scss — ported verbatim in geometry,
       with the icon tinted red once there are failed attempts on record. */
    .single-stats-box {
      .title {
        margin-inline-start: 18px;
        min-width: 0;

        h3 {
          margin-block: 6px 0;
          font-size: 20px;
          font-family: var(--fontFamily) !important;
          overflow-wrap: anywhere;
        }
      }

      .icon {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 60px;
        height: 60px;
        border-radius: 10px;
        background: rgba(85, 112, 241, 0.12);
        color: var(--heraBlueColor);
        font-size: 35px;
        transition: var(--transition);

        i {
          line-height: 1;
        }
      }

      .is-warning .icon {
        background: rgba(255, 84, 112, 0.12);
        color: var(--dangerColor);
      }

      &:hover .icon {
        color: var(--whiteColor);
        background-color: var(--heraBlueColor);
      }

      &:hover .is-warning .icon {
        background-color: var(--dangerColor);
      }
    }

    .admin-detail__stat-note {
      margin-block-start: 2px;
      font-size: 12.5px;
    }

    :host-context(body.dark-theme) {
      .admin-detail__avatar {
        border-color: #14171c;
      }

      .admin-detail__headline h4 {
        color: var(--whiteColor);
      }

      .admin-detail__role-chip {
        background-color: #1e2227;
        color: #828690;
      }

      .admin-detail__status {
        background-color: #1e2227;
        border-color: rgba(255, 255, 255, 0.1);
      }

      .admin-detail__status-label {
        color: #828690;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .single-stats-box .icon {
        transition: none;
      }
    }

    @media (max-width: 991px) {
      .admin-detail__actions {
        width: 100%;
        justify-content: flex-start;
      }
    }

    @media (max-width: 767px) {
      .admin-detail__banner {
        height: 72px;
      }

      .admin-detail__identity {
        margin-block-start: -32px;
      }

      .admin-detail__person {
        align-items: center;
        gap: 14px;
      }

      .admin-detail__avatar {
        width: 72px;
        height: 72px;
      }

      .admin-detail__initials {
        font-size: 24px;
      }

      .admin-detail__headline h4 {
        font-size: 17px;
      }

      .single-stats-box {
        .icon {
          width: 50px;
          height: 50px;
          border-radius: 5px;
          font-size: 25px;
        }

        .title {
          margin-inline-start: 15px;

          h3 {
            font-size: 17px;
          }
        }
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
  readonly initials = computed(() => personInitials(this.admin()?.name ?? ''));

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

  blockedStateLabel(admin: Administrator): string {
    return this.blockedLabels()[admin.blocked];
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
