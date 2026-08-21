import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { KeyValuePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { BranchAddressTypeLabels } from '@domain/enums/branch-address-type';
import { TenantBranch } from '@domain/models/tenant-branch.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { LocationMapComponent } from '@shared/components/location-picker/location-map.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { TENANT_BRANCH_PERMISSIONS } from '../../tenant-branches.permissions';
import { createTenantBranchActions } from '../../tenant-branch-actions';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';
import { numericRouteId } from '@shared/utils/route-params';
import { PageStatus } from '@shared/utils/page-status';

/** One locale's address text, ready to render. */
interface LocalizedAddress {
  locale: string;
  address: string;
  label: string | null;
}

@Component({
  selector: 'app-tenant-branch-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    KeyValuePipe,
    MatButtonModule,
    MatCardModule,
    ActionButtonComponent,
    HasPermissionDirective,
    ErrorStateComponent,
    LoadingBlockComponent,
    LocationMapComponent,
    NotFoundStateComponent,
    UserInfoComponent,
  ],
  templateUrl: './tenant-branch-detail.component.html',
  styleUrl: './tenant-branch-detail.component.scss',
})
export class TenantBranchDetailComponent {
  private readonly branchesApi = inject(TenantBranchesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly actions = createTenantBranchActions(this.branchesApi);
  private readonly reloadRequest = new Subject<void>();

  readonly branchesUpdatePermission = TENANT_BRANCH_PERMISSIONS.update;
  readonly branchesDestroyPermission = TENANT_BRANCH_PERMISSIONS.destroy;
  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly branch = signal<TenantBranch | null>(null);

  readonly addressTypeLabel = computed(() => {
    const type = this.branch()?.address?.type;
    return type === null || type === undefined ? null : BranchAddressTypeLabels[type];
  });

  /**
   * The address text per locale. Both are shown side by side rather than only
   * the active locale's: an operator moderating a tenant needs to see that the
   * Arabic address was actually filled in.
   */
  readonly localizedAddresses = computed<readonly LocalizedAddress[]>(() => {
    const translations = this.branch()?.address?.translations;
    if (!translations) {
      return [];
    }

    return Object.entries(translations)
      .filter(([, fields]) => Boolean(fields?.address || fields?.label))
      .map(([locale, fields]) => ({
        locale,
        address: fields?.address ?? '',
        label: fields?.label ?? null,
      }));
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.branch.set(null);
            return EMPTY;
          }

          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.loadBranch(id)),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  confirmDelete(branch: TenantBranch): void {
    this.actions.confirmDelete(branch, {
      onSuccess: () => void this.router.navigate(['/tenant-branches']),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  backToList(): void {
    void this.router.navigate(['/tenant-branches']);
  }

  private loadBranch(id: number) {
    this.status.set('loading');
    return this.branchesApi.show(id).pipe(
      tap((branch) => {
        if (!branch) {
          this.status.set('not-found');
          this.branch.set(null);
          return;
        }
        this.branch.set(branch);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.branch.set(null);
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
      this.branch.set(null);
      return true;
    }
    return false;
  }
}
