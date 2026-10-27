import { RELATED_LIST_SCOPE } from '@shared/utils/related-list';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EnvironmentInjector,
  Injector,
  OnInit,
  Signal,
  computed,
  inject,
  input,
  runInInjectionContext,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { GeoLevel } from '@domain/models/geo.model';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableColumn,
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
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { FilterSpec } from '@shared/utils/list-query';
import { ListPageController } from '@shared/utils/list-page';
import { GeoFilters, GeoListQuery } from '../../models/geo-filters.model';
import { GeoLevelConfig, geoLevelConfig } from '../../geo-level.config';
import { createGeoActions } from '../../geo-actions';
import { GeoLookupService } from '../../services/geo-lookup.service';
import { GeoListItem, GeoResourceService } from '../../services/geo-resource.service';
import {
  buildCityColumns,
  buildCityFilters,
  buildCountryColumns,
  buildCountryFilters,
  buildStateColumns,
  buildStateFilters,
  geoSortDefinition,
  geoStatusFilter,
  geoStatusLabels,
} from '../geo-list-view';

/**
 * The countries, states and cities list — one screen, three configurations.
 *
 * Which level it renders comes from the route's `geoLevel` data, or from the
 * optional {@link level} input when the same component is embedded on a parent
 * detail tab. Scoped parent ids force the corresponding list filters so a
 * country detail's States tab never shows another country's rows.
 */
@Component({
  selector: 'app-geo-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    HasPermissionDirective,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    ExportButtonComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './geo-list.component.html',
  styleUrl: './geo-list.component.scss',
})
export class GeoListComponent implements OnInit {
  readonly relatedScope = inject(RELATED_LIST_SCOPE, { optional: true });
  private readonly geoApi = inject(GeoResourceService);
  private readonly lookup = inject(GeoLookupService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly environmentInjector = inject(EnvironmentInjector);

  /**
   * Overrides the route's `geoLevel` when this list is embedded (e.g. states
   * under `/geo/countries/:id`). Null keeps the routed configuration.
   */
  readonly level = input<GeoLevel | null>(null);
  /** Fixed by a country detail tab; null keeps the cross-country list. */
  readonly scopedCountryId = input<number | null>(null);
  /** Fixed by a state detail tab; null keeps the cross-state list. */
  readonly scopedStateId = input<number | null>(null);

  readonly isScoped = computed(
    () => this.scopedCountryId() !== null || this.scopedStateId() !== null,
  );

  config!: GeoLevelConfig;
  private actions!: ReturnType<typeof createGeoActions>;
  private list!: ListPageController<GeoListItem, GeoFilters>;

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

  readonly isFiltered = computed(() => {
    if (!this.isScoped()) {
      return this.list.isFiltered();
    }
    // Parent ids are forced by the host, not by the operator.
    const current = this.query();
    return Boolean(current.search) || current.isActive !== undefined;
  });

  readonly togglingId = computed(() => this.actions.togglingId());

  readonly statusLabels = translatedComputed(() => geoStatusLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => geoSortDefinition(this.i18n));

  readonly columns = translatedComputed<readonly DataTableColumn<GeoListItem>[]>(() => {
    switch (this.config.level) {
      case 'country':
        return buildCountryColumns(this.i18n) as readonly DataTableColumn<GeoListItem>[];
      case 'state':
        return buildStateColumns(this.i18n, {
          includeCountry: this.scopedCountryId() === null,
        }) as readonly DataTableColumn<GeoListItem>[];
      case 'city':
        return buildCityColumns(this.i18n, {
          includeCountry: this.scopedCountryId() === null,
          includeState: this.scopedStateId() === null,
        }) as readonly DataTableColumn<GeoListItem>[];
    }
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => {
    const countrySource = (query: { search?: string; per_page: number }) =>
      this.lookup.countries(query);
    const currencySource = (query: { search?: string; per_page: number }) =>
      this.currencyLookup.activeCurrencies(query);
    const stateSource = (query: { search?: string; per_page: number }) =>
      this.lookup.states({
        ...query,
        countryId: this.scopedCountryId() ?? this.query().countryId,
      });

    switch (this.config.level) {
      case 'country':
        return buildCountryFilters(this.i18n, currencySource);
      case 'state':
        return this.scopedCountryId() !== null
          ? [geoStatusFilter(this.i18n)]
          : buildStateFilters(this.i18n, countrySource);
      case 'city':
        if (this.scopedStateId() !== null) {
          return [geoStatusFilter(this.i18n)];
        }
        if (this.scopedCountryId() !== null) {
          // Country is fixed; still let the operator narrow by state.
          return [
            geoStatusFilter(this.i18n),
            {
              kind: 'entity',
              key: 'stateId',
              label: this.i18n.instant('geo.filters.state'),
              source: stateSource,
            },
          ];
        }
        return buildCityFilters(this.i18n, countrySource, stateSource);
    }
  });

  readonly exportApi: SyncExportButtonApi = {
    download: () => this.geoApi.exportFile(this.config.level, this.scopedListQuery()),
  };

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.config.permissions.create)
      ? this.i18n.instant(`${this.config.namespace}.actions.create`)
      : null,
  );

  ngOnInit(): void {
    // Inputs are set before ngOnInit (including embedded `level` / scoped ids).
    // createGeoActions uses inject(), so wrap it in the environment injector.
    this.config = geoLevelConfig(this.level() ?? (this.route.snapshot.data['geoLevel'] as string));
    this.actions = runInInjectionContext(this.environmentInjector, () =>
      createGeoActions(this.config.level, this.geoApi.mutationsFor(this.config.level)),
    );
    this.list = new ListPageController<GeoListItem, GeoFilters>(
      {
        fixedFilters: this.relatedScope ?? undefined,
        fetch: (query) =>
          this.geoApi.list(this.config.level, this.mergeScope(query as GeoListQuery)),
        filters: this.config.filterSpec as FilterSpec<GeoFilters>,
      },
      {
        route: this.route,
        router: this.router,
        destroyRef: this.destroyRef,
        injector: this.injector,
      },
    );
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

  goToCreate(): void {
    void this.router.navigate(['/geo', this.config.route, 'new'], {
      queryParams: {
        countryId: this.scopedCountryId(),
        stateId: this.scopedStateId(),
      },
    });
  }

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: GeoListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.config.permissions.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: GeoListItem): (string | number)[] {
    return ['/geo', this.config.route, row.id];
  }

  editLink(row: GeoListItem): (string | number)[] {
    return ['/geo', this.config.route, row.id, 'edit'];
  }

  confirmDelete(row: GeoListItem): void {
    this.actions.confirmDelete(row, { onSuccess: () => this.list.reload() });
  }

  toggleActive(row: GeoListItem): void {
    this.actions.toggleActive(row, { onSuccess: () => this.list.reload() });
  }

  private scopedListQuery(): GeoListQuery {
    return this.mergeScope(this.query() as GeoListQuery);
  }

  private mergeScope(query: GeoListQuery): GeoListQuery {
    const countryId = this.scopedCountryId();
    const stateId = this.scopedStateId();
    return {
      ...query,
      ...(countryId !== null ? { countryId } : {}),
      ...(stateId !== null ? { stateId } : {}),
    };
  }
}
