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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { UserGroup } from '@domain/models/user-group.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';

import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { USER_GROUP_PERMISSIONS } from '../../user-groups.permissions';
import {
  USER_GROUP_FILTER_SPEC,
  USER_GROUP_PAGE_SIZE,
  USER_GROUP_PAGE_SIZE_OPTIONS,
  USER_GROUP_SORTABLE_COLUMNS,
  UserGroupFilters,
  UserGroupListQuery,
} from '../../models/user-group-filters.model';
import { UserGroupsApiService } from '../../services/user-groups-api.service';
import {
  booleanChipValue,
  userGroupColumns,
  userGroupDefaultLabels,
  userGroupDefaultVariant,
  userGroupFilters,
  userGroupSortDefinition,
  userGroupTenantName,
} from '../user-group-list-view';

/**
 * Cross-tenant user-group oversight. **Read-only by contract** — the admin
 * route file exposes index + show only, and `config/acl.php` declares no
 * create/update/destroy key — so there is no create button, no row mutation
 * menu and no export control (this surface has no `/export` route either).
 *
 * `indexWith()` eager-loads `tenant` and the Admin resource *serializes* it
 * as `{id, name}`, so the owning-tenant column reads off the row; the cached
 * `TenantLookup` is only a `whenLoaded`-elision fallback.
 *
 * Doubles as an embedded related-list (e.g. a tenant detail page's Groups tab)
 * via `RELATED_LIST_SCOPE`, whose keys are applied to every fetch and whose
 * filter controls are hidden.
 */
@Component({
  selector: 'app-user-group-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './user-group-list.component.html',
  styleUrl: './user-group-list.component.scss',
})
export class UserGroupListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly api = inject(UserGroupsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);

  readonly permissionsMap = USER_GROUP_PERMISSIONS;
  readonly pageSizeOptions = USER_GROUP_PAGE_SIZE_OPTIONS;
  readonly defaultPageSize = USER_GROUP_PAGE_SIZE;
  readonly sortableColumns = USER_GROUP_SORTABLE_COLUMNS;

  private list!: ListPageController<UserGroup, UserGroupFilters>;

  ngOnInit(): void {
    this.list = new ListPageController<UserGroup, UserGroupFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query: UserGroupListQuery) => this.api.listRecords(query),
        filters: USER_GROUP_FILTER_SPEC,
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

  readonly defaultLabels = translatedComputed(() => userGroupDefaultLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => userGroupSortDefinition(this.i18n));
  readonly columns = translatedComputed(() =>
    userGroupColumns(this.i18n, this.locale, this.tenantLookup),
  );

  /**
   * A filter whose key is fixed by an embedding detail page is hidden: the
   * parent scope is immutable, so the control would be a dead input.
   */
  readonly filterDefinitions = translatedComputed(() => {
    const scoped = this.relatedScope ?? {};
    return userGroupFilters(this.i18n, {
      tenant: (query) => this.tenantsApi.listDropdown(query.search),
    }).filter((filter) => !(filter.key in scoped));
  });

  /** "All tenants" badge whenever no `tenantId` filter is set (plan §5.2). */
  readonly isAllTenants = computed(() => this.query().tenantId === undefined);

  readonly chipValue = booleanChipValue;
  readonly defaultVariant = userGroupDefaultVariant;

  tenantName(row: UserGroup): string {
    return userGroupTenantName(row, this.tenantLookup.nameFor(row.tenant_id));
  }

  memberCount(row: UserGroup): string {
    return row.member_count === undefined
      ? this.i18n.instant('userGroups.emptyValue')
      : String(row.member_count);
  }

  description(row: UserGroup): string {
    return row.description?.trim() || this.i18n.instant('userGroups.emptyValue');
  }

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

  /** Whole-row destination for the shared data table; mirrors the row's View link. */
  readonly rowLinkFor = (row: UserGroup): (string | number)[] => this.detailLink(row);

  detailLink(row: UserGroup): (string | number)[] {
    return ['/user-groups', row.id];
  }
}
