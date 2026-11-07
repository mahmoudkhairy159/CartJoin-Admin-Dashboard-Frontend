import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';
import { FormsModule } from '@angular/forms';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { CategoryTreeNode } from '@domain/models/category.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PageStatus } from '@shared/utils/page-status';
import { CategoryTreeNodeComponent } from '../../components/category-tree-node/category-tree-node.component';
import { CATEGORY_PERMISSIONS } from '../../categories.permissions';
import { CategoriesApiService } from '../../services/categories-api.service';
import { categoryStatusLabels } from '../category-list-view';

/**
 * `/categories/tree` — the tenant-scoped hierarchy view.
 *
 * The tree endpoint takes a **mandatory snake_case `tenant_id`** query
 * parameter and returns a 500 (not a 422) when it is missing or invalid, so
 * this screen renders a tenant gate first and issues **no request** until a
 * tenant is chosen (Constraint 4). A chosen tenant rides the URL as `?tenant=`
 * so a tree view is shareable and survives reload.
 */
@Component({
  selector: 'app-category-tree',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    ActionButtonComponent,
    CategoryTreeNodeComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
  ],
  templateUrl: './category-tree.component.html',
  styleUrl: './category-tree.component.scss',
})
export class CategoryTreeComponent {
  readonly tenantScope = inject(TenantScopeService);
  private readonly api = inject(CategoriesApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = CATEGORY_PERMISSIONS;
  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly tenantId = signal<number | null>(null);
  readonly tree = signal<CategoryTreeNode[] | null>(null);
  /** Node ids currently expanded. */
  readonly expandedIds = signal<ReadonlySet<number>>(new Set());

  readonly statusLabels = translatedComputed(() => categoryStatusLabels(this.i18n));
  readonly tenantSource = (query: { search?: string }) =>
    this.tenantsApi.listDropdown(query.search);

  readonly nodeCount = computed(() => {
    const count = (nodes: readonly CategoryTreeNode[]): number =>
      nodes.reduce((total, node) => total + 1 + count(node.children ?? []), 0);
    return count(this.tree() ?? []);
  });

  constructor() {
    this.route.queryParamMap
      .pipe(
        switchMap((params) => {
          const raw = params.get('tenant');
          const parsed = raw === null ? null : Number(raw);
          const nextTenantId =
            this.tenantScope.tenantId() ??
            (Number.isInteger(parsed) && parsed !== null && parsed > 0 ? parsed : null);
          this.tenantId.set(nextTenantId);

          if (nextTenantId === null) {
            // No tenant chosen: no request fires (a bare /tree call 500s).
            this.tree.set(null);
            this.status.set('ready');
            return EMPTY;
          }

          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.load(nextTenantId)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  onTenantChange(tenantId: number | null): void {
    if (this.tenantScope.isScoped()) {
      return;
    }
    this.expandedIds.set(new Set());
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tenant: tenantId ?? null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onExpandedIds(ids: ReadonlySet<number>): void {
    this.expandedIds.set(ids);
  }

  expandAll(): void {
    const ids = new Set<number>();
    const walk = (nodes: readonly CategoryTreeNode[]): void => {
      for (const node of nodes) {
        if ((node.children ?? []).length > 0) {
          ids.add(node.id);
          walk(node.children ?? []);
        }
      }
    };
    walk(this.tree() ?? []);
    this.expandedIds.set(ids);
  }

  collapseAll(): void {
    this.expandedIds.set(new Set());
  }

  backToList(): void {
    void this.router.navigate(['/categories']);
  }

  create(): void {
    void this.router.navigate(['/categories/new'], {
      queryParams: { tenantId: this.tenantId() },
    });
  }

  private load(tenantId: number) {
    this.status.set('loading');
    return this.api.tree(tenantId).pipe(
      tap((tree) => {
        this.tree.set(tree ?? []);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
