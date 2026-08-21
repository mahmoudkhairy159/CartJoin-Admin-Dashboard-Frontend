import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { TenantBranchListItem } from '@domain/models/tenant-branch.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DataTableActionsDirective,
  DataTableComponent,
  DataTableColumn,
  DataTablePageEvent,
  DataTableTitleDirective,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { TENANT_BRANCH_PERMISSIONS } from '@features/tenant-branches/tenant-branches.permissions';
import { TenantBranchesApiService } from '@features/tenant-branches/services/tenant-branches-api.service';

type TabStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

@Component({
  selector: 'app-tenant-branches-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    HasPermissionDirective,
    DataTableComponent,
    DataTableTitleDirective,
    DataTableActionsDirective,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  template: `
    @if (!canShow()) {
      <!-- Gated: no tenant-branches.show → render nothing. -->
    } @else if (status() === 'idle' || status() === 'loading') {
      <app-loading-block [label]="'tenantBranches.list.loading' | translate" />
    } @else if (status() === 'error') {
      <app-error-state
        [title]="'tenantBranches.list.error.title' | translate"
        [message]="errorMessage() | translate"
        [retryLabel]="'actions.retry' | translate"
        (retry)="reload()"
      />
    } @else if (status() === 'empty') {
      <app-empty-state
        icon="ri-map-pin-line"
        [title]="'tenantBranches.list.empty.title' | translate"
        [description]="'tenantBranches.list.empty.description' | translate"
      />
      <div *appHasPermission="createPermission" class="mt-20">
        <app-action-button
          variant="primary"
          icon="ri-add-line"
          testId="add-tenant-branch"
          (clicked)="addBranch()"
        >
          {{ 'tenantBranches.actions.create' | translate }}
        </app-action-button>
      </div>
    } @else {
      <app-data-table
        [columns]="columns()"
        [data]="page()"
        [sortableColumns]="[]"
        (pageChange)="onPage($event)"
      >
        <h2 appDataTableTitle>{{ 'tenants.tabs.branches' | translate }}</h2>
        <app-action-button
          *appHasPermission="createPermission"
          appDataTableActions
          variant="primary"
          icon="ri-add-line"
          testId="add-tenant-branch"
          (clicked)="addBranch()"
        >
          {{ 'tenantBranches.actions.create' | translate }}
        </app-action-button>
      </app-data-table>
    }
  `,
})
export class TenantBranchesTabComponent {
  private readonly branchesApi = inject(TenantBranchesApiService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private fetchedTenantId: number | null = null;

  readonly tenantId = input.required<number>();
  /** Parent sets this when the Branches tab is selected — fetch is deferred. */
  readonly active = input(false);

  readonly showPermission = TENANT_BRANCH_PERMISSIONS.show;
  readonly createPermission = TENANT_BRANCH_PERMISSIONS.create;
  readonly status = signal<TabStatus>('idle');
  readonly errorMessage = signal('errors.generic');
  readonly page = signal<Paginated<TenantBranchListItem> | null>(null);
  readonly query = signal({ page: 1, per_page: 10 });
  readonly canShow = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.showPermission),
  );

  /** No owning-tenant column — every row belongs to the viewed tenant (FR-030). */
  readonly columns = translatedComputed<readonly DataTableColumn<TenantBranchListItem>[]>(() => [
    {
      key: 'name',
      header: this.i18n.instant('tenantBranches.list.columns.identity'),
      cell: (row) => row.name,
    },
    {
      key: 'address',
      header: this.i18n.instant('tenantBranches.list.columns.address'),
      // The 1:1 address row is created by the API write path, but a branch
      // seeded another way may not have one.
      cell: (row) => row.address?.address ?? this.i18n.instant('tenantBranches.detail.emptyValue'),
    },
  ]);

  constructor() {
    effect(() => {
      const tenantId = this.tenantId();
      if (this.fetchedTenantId !== tenantId) {
        this.fetchedTenantId = null;
        this.query.set({ page: 1, per_page: 10 });
        this.page.set(null);
        this.status.set('idle');
      }
      if (this.active() && this.canShow() && this.fetchedTenantId !== tenantId) {
        this.fetchedTenantId = tenantId;
        this.reload();
      }
    });
  }

  reload(): void {
    if (!this.canShow()) {
      return;
    }
    this.status.set('loading');
    const { page, per_page } = this.query();
    this.branchesApi
      .listByTenant(this.tenantId(), { page, per_page })
      .pipe(
        tap((result) => {
          this.page.set(result ?? null);
          const total = result?.pagination.total ?? 0;
          this.status.set(total === 0 ? 'empty' : 'ready');
        }),
        catchError((error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  onPage(event: DataTablePageEvent): void {
    this.query.set({ page: event.page, per_page: event.per_page });
    this.reload();
  }

  addBranch(): void {
    void this.router.navigate(['/tenant-branches/new'], {
      queryParams: { tenantId: this.tenantId() },
    });
  }
}
