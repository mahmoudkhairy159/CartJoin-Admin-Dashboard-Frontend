import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Signal,
  computed,
  inject,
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
  geoStatusLabels,
} from '../geo-list-view';

/**
 * The countries, states and cities list — one screen, three configurations.
 *
 * Which level it renders comes from the route's `geoLevel` data, so the three
 * routes share this component rather than cloning ~200 lines of identical
 * paging, filtering, permission-gating and empty-state handling three times.
 * Everything that genuinely differs (columns, filters, permissions, i18n
 * namespace) is read from {@link GeoLevelConfig}.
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
export class GeoListComponent {
  private readonly geoApi = inject(GeoResourceService);
  private readonly lookup = inject(GeoLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly config: GeoLevelConfig = geoLevelConfig(this.route.snapshot.data['geoLevel'] as string);

  private readonly actions = createGeoActions(
    this.config.level,
    this.geoApi.mutationsFor(this.config.level),
  );

  private readonly list = new ListPageController<GeoListItem, GeoFilters>(
    {
      fetch: (query) => this.geoApi.list(this.config.level, query as GeoListQuery),
      // Each level declares a different key set; the controller only iterates
      // the spec's own keys, so widening the type here is safe and is the one
      // place the three shapes meet.
      filters: this.config.filterSpec as FilterSpec<GeoFilters>,
    },
    { route: this.route, router: this.router, destroyRef: this.destroyRef },
  );

  readonly query = this.list.query;
  readonly status = this.list.status;
  readonly page = this.list.page;
  readonly errorMessage = this.list.errorMessage;
  readonly sortState = this.list.sortState;
  readonly isFiltered = this.list.isFiltered;
  readonly filterQuery: Signal<FilterBarQuery> = this.list.filterQuery;
  readonly togglingId = computed(() => this.actions.togglingId());

  readonly statusLabels = translatedComputed(() => geoStatusLabels(this.i18n));
  readonly sortDefinition = translatedComputed(() => geoSortDefinition(this.i18n));

  readonly columns = translatedComputed<readonly DataTableColumn<GeoListItem>[]>(() => {
    switch (this.config.level) {
      case 'country':
        return buildCountryColumns(this.i18n) as readonly DataTableColumn<GeoListItem>[];
      case 'state':
        return buildStateColumns(this.i18n) as readonly DataTableColumn<GeoListItem>[];
      case 'city':
        return buildCityColumns(this.i18n) as readonly DataTableColumn<GeoListItem>[];
    }
  });

  readonly filterDefinitions = translatedComputed<readonly FilterDefinition[]>(() => {
    const countrySource = (query: { search?: string; per_page: number }) =>
      this.lookup.countries(query);
    const stateSource = (query: { search?: string; per_page: number }) =>
      this.lookup.states({ ...query, countryId: this.query().countryId });

    switch (this.config.level) {
      case 'country':
        return buildCountryFilters(this.i18n);
      case 'state':
        return buildStateFilters(this.i18n, countrySource);
      case 'city':
        return buildCityFilters(this.i18n, countrySource, stateSource);
    }
  });

  readonly exportApi: SyncExportButtonApi = {
    download: () => this.geoApi.exportFile(this.config.level, this.query() as GeoListQuery),
  };

  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, this.config.permissions.create)
      ? this.i18n.instant(`${this.config.namespace}.actions.create`)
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

  goToCreate(): void {
    void this.router.navigate(['/geo', this.config.route, 'new']);
  }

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
}
