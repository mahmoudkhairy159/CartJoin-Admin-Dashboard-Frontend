import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  OnInit,
  Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { CouponType } from '@domain/enums/coupon-type';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Coupon } from '@domain/models/coupon.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  ExportButtonComponent,
  SyncExportButtonApi,
} from '@shared/components/export-button/export-button.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { syncExportButtonApi } from '@shared/utils/crud-adapters';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { createCouponActions } from '../../coupon-actions';
import { COUPON_PERMISSIONS } from '../../coupons.permissions';
import {
  COUPON_FILTER_SPEC,
  COUPON_SORTABLE_COLUMNS,
  CouponFilters,
  CouponListQuery,
} from '../../models/coupon-filters.model';
import { CouponsApiService } from '../../services/coupons-api.service';
import {
  couponColumns,
  couponFilters,
  couponSortDefinition,
  couponStatusLabels,
  couponTypeLabels,
} from '../coupon-list-view';

/**
 * Platform-admin coupon list: full CRUD + sync export + redemption history
 * entry point. No toggle endpoint exists — `is_active` changes go through
 * the edit form.
 */
@Component({
  selector: 'app-coupon-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './coupon-list.component.html',
  styleUrl: './coupon-list.component.scss',
})
export class CouponListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(CouponsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly permissionsMap = COUPON_PERMISSIONS;
  /** Generated enum exposed for template type comparisons (AOT-safe). */
  readonly couponType = CouponType;
  private readonly actions = createCouponActions({ destroy: (id) => this.api.destroy(id) });

  private list!: ListPageController<Coupon, CouponFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<Coupon, CouponFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: CouponListQuery) => this.api.listRecords(query),
        filters: COUPON_FILTER_SPEC,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
  }

  get query() {
    return this.list.query;
  }
  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get sortState() {
    return this.list.sortState;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  get isFiltered() {
    return this.list.isFiltered;
  }

  readonly statusLabels = translatedComputed(() => couponStatusLabels(this.i18n));
  readonly typeLabels = translatedComputed(() => couponTypeLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => couponSortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    couponColumns(this.i18n, this.locale, this.tenantLookup),
  );

  tenantName(row: Coupon): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }
  readonly filterDefinitions = translatedComputed(() =>
    couponFilters(this.i18n, (query) => this.tenantsApi.listDropdown(query.search)),
  );

  readonly exportApi: SyncExportButtonApi = syncExportButtonApi(this.api, () => this.query());

  /** "All tenants" badge whenever no `tenantId` filter is set (§5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, COUPON_PERMISSIONS.create)
      ? this.i18n.instant('coupons.actions.create')
      : null,
  );

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  applySort(sort: DataTableSort | FilterBarSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/coupons/new'], {
      queryParams: { tenantId: this.query().tenantId },
    });
  }

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: Coupon): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, COUPON_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: Coupon): (string | number)[] {
    return ['/coupons', row.id];
  }

  editLink(row: Coupon): (string | number)[] {
    return ['/coupons', row.id, 'edit'];
  }

  redemptionsLink(row: Coupon): (string | number)[] {
    return ['/coupons', row.id, 'redemptions'];
  }

  confirmDelete(row: Coupon): void {
    this.actions.confirmDelete(
      { id: row.id, code: row.code },
      {
        onSuccess: () => this.list.reload(),
        onError: (error) => this.handleMutationError(error),
      },
    );
  }

  readonly sortableColumns = COUPON_SORTABLE_COLUMNS;

  /**
   * A redeemed-coupon refusal is 422 WITHOUT an `errors` map — the domain
   * message is toasted by the confirm action and the row must survive, so the
   * handler only intercepts 404 (row already gone elsewhere).
   */
  private handleMutationError(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.toast.info('coupons.delete.notFound');
      this.list.reload();
      return true;
    }
    return false;
  }
}
