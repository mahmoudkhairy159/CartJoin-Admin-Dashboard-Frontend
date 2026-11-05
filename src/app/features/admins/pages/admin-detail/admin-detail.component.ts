import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, filter, finalize, switchMap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Administrator } from '@domain/models/admin.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '@shared/components/confirm-dialog/confirm-dialog.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { personInitials } from '@shared/utils/person-initials';
import { AdminsApiService } from '../../services/admins-api.service';
import { numericRouteId } from '@shared/utils/route-params';
import { PageStatus } from '@shared/utils/page-status';

const ADMINS_UPDATE_PERMISSION = 'admins.update' satisfies PermissionKey;
const ADMINS_DESTROY_PERMISSION = 'admins.destroy' satisfies PermissionKey;
const ADMINS_REACTIVATE_PERMISSION = 'admins.reactivate' satisfies PermissionKey;

@Component({
  selector: 'app-admin-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    DatePipe,
    RouterLink,
    TranslatePipe,
    MatCardModule,
    MatSlideToggleModule,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './admin-detail.component.html',
})
export class AdminDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly adminsApi = inject(AdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly adminsUpdatePermission = ADMINS_UPDATE_PERMISSION;
  readonly adminsDestroyPermission = ADMINS_DESTROY_PERMISSION;
  readonly adminsReactivatePermission = ADMINS_REACTIVATE_PERMISSION;
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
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
  /**
   * The toolbar's status switch doubles as the readout, so the identity chips
   * only repeat the active state when this actor has no switch.
   */
  readonly canToggleStatus = computed(() =>
    this.permissions.has(this.session.admin()?.role, ADMINS_UPDATE_PERMISSION),
  );
  /**
   * Reactivate is the only status entry in the menu: it needs the permission
   * and only applies to an admin that is currently inactive.
   */
  readonly canReactivate = computed(
    () =>
      this.admin()?.is_active !== 1 &&
      this.permissions.has(this.session.admin()?.role, ADMINS_REACTIVATE_PERMISSION),
  );

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
  }

  reload(): void {
    const id = numericRouteId(this.route.snapshot.paramMap.get('id'));
    if (id === null) {
      this.status.set('not-found');
      this.refreshing.set(false);
      this.admin.set(null);
      return;
    }

    const isRefresh = this.admin()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.admin.set(null);
      this.status.set('loading');
    }
    this.adminsApi
      .show(id)
      .pipe(
        finalize(() => this.refreshing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (admin) => {
          if (!admin) {
            this.status.set('not-found');
            this.admin.set(null);
            return;
          }
          this.admin.set(admin);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.admin.set(null);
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
            this.admin.set(null);
            return;
          }
          this.toast.error(error.message);
        },
      });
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
            this.admin.set(null);
            return;
          }
          this.toast.error(error.message);
        },
      });
  }
}
