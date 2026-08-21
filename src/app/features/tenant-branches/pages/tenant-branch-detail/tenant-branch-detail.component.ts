import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { BranchAddressTypeLabels } from '@domain/enums/branch-address-type';
import { TenantBranch } from '@domain/models/tenant-branch.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { TENANT_BRANCH_PERMISSIONS } from '../../tenant-branches.permissions';
import { createTenantBranchActions } from '../../tenant-branch-actions';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';

type DetailStatus = 'loading' | 'ready' | 'error' | 'not-found';

@Component({
  selector: 'app-tenant-branch-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    ActionButtonComponent,
    HasPermissionDirective,
    ErrorStateComponent,
    LoadingBlockComponent,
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
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly actions = createTenantBranchActions(this.branchesApi, this.i18n);
  private readonly reloadRequest = new Subject<void>();

  readonly branchesUpdatePermission = TENANT_BRANCH_PERMISSIONS.update;
  readonly branchesDestroyPermission = TENANT_BRANCH_PERMISSIONS.destroy;
  readonly status = signal<DetailStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly branch = signal<TenantBranch | null>(null);
  readonly addressTypeLabel = computed(() => {
    const type = this.branch()?.address.type;
    return type === null || type === undefined ? null : BranchAddressTypeLabels[type];
  });

  constructor() {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericId(params.get('id'));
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
        takeUntilDestroyed(this.destroyRef),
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

function numericId(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
