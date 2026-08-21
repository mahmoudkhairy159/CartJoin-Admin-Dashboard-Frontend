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
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Tenant } from '@domain/models/tenant.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { personInitials } from '@shared/utils/person-initials';
import { TENANT_BRANCH_PERMISSIONS } from '../../../tenant-branches/tenant-branches.permissions';
import { TENANT_PERMISSIONS } from '../../tenants.permissions';
import { createTenantActions } from '../../tenant-actions';
import { tenantTypeLabels } from '../tenant-list/tenant-list-view';
import { TenantsApiService } from '../../services/tenants-api.service';
import { TenantBranchesTabComponent } from './tabs/tenant-branches-tab/tenant-branches-tab.component';

type DetailStatus = 'loading' | 'ready' | 'error' | 'not-found';

/** Data-driven tab ids — feature 005 adds an Admins tab beside these. */
export type TenantDetailTabId = 'overview' | 'branches';

export interface TenantDetailTab {
  id: TenantDetailTabId;
  labelKey: string;
  /** When set, the tab is omitted unless the operator holds this permission. */
  permission?: PermissionKey;
}

@Component({
  selector: 'app-tenant-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatSlideToggleModule,
    MatTabsModule,
    ActionButtonComponent,
    HasPermissionDirective,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    StatusChipComponent,
    TenantBranchesTabComponent,
  ],
  templateUrl: './tenant-detail.component.html',
  styleUrl: './tenant-detail.component.scss',
})
export class TenantDetailComponent {
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly actions = createTenantActions(this.tenantsApi, this.i18n);
  private readonly reloadRequest = new Subject<void>();

  readonly tenantsShowPermission = TENANT_PERMISSIONS.show;
  readonly tenantsUpdatePermission = TENANT_PERMISSIONS.update;
  readonly tenantsDestroyPermission = TENANT_PERMISSIONS.destroy;
  readonly status = signal<DetailStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly tenant = signal<Tenant | null>(null);
  readonly selectedTabIndex = signal(0);
  readonly togglingId = this.actions.togglingId;
  readonly activeLabels = this.actions.activeLabels;
  readonly typeLabels = translatedComputed(() => tenantTypeLabels(this.i18n));
  readonly initials = computed(() => personInitials(this.tenant()?.name ?? ''));
  readonly canToggleActive = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.tenantsUpdatePermission),
  );

  /**
   * Tab catalogue. Feature 005 inserts an Admins entry here — keep the list
   * data-driven so that addition is a single row, not a template rewrite.
   */
  readonly allTabs: readonly TenantDetailTab[] = [
    { id: 'overview', labelKey: 'tenants.tabs.overview' },
    {
      id: 'branches',
      labelKey: 'tenants.tabs.branches',
      permission: TENANT_BRANCH_PERMISSIONS.show,
    },
  ];

  readonly visibleTabs = computed(() =>
    this.allTabs.filter((tab) => {
      if (!tab.permission) {
        return true;
      }
      return this.permissions.has(this.session.admin()?.role, tab.permission);
    }),
  );

  readonly selectedTabId = computed(() => {
    const tabs = this.visibleTabs();
    return tabs[this.selectedTabIndex()]?.id ?? 'overview';
  });

  constructor() {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.tenant.set(null);
            return EMPTY;
          }

          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.loadTenant(id)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  onTabChange(index: number): void {
    this.selectedTabIndex.set(index);
  }

  reload(): void {
    this.reloadRequest.next();
  }

  confirmDelete(tenant: Tenant): void {
    this.actions.confirmDelete(tenant, {
      onSuccess: () => void this.router.navigate(['/tenants']),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  confirmToggleActive(tenant: Tenant, event: MouseEvent): void {
    this.actions.confirmToggleActive(tenant, event, {
      onSuccess: () => this.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  backToList(): void {
    void this.router.navigate(['/tenants']);
  }

  activeStateLabel(tenant: Tenant): string {
    return this.activeLabels()[tenant.is_active];
  }

  typeLabel(tenant: Tenant): string {
    return this.typeLabels()[tenant.type];
  }

  private loadTenant(id: number) {
    this.status.set('loading');
    return this.tenantsApi.show(id).pipe(
      tap((tenant) => {
        if (!tenant) {
          this.status.set('not-found');
          this.tenant.set(null);
          return;
        }
        this.tenant.set(tenant);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.tenant.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
    );
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      this.tenant.set(null);
      return true;
    }
    return false;
  }
}

function numericId(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
