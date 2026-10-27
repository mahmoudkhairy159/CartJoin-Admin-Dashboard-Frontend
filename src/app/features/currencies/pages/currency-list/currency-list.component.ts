import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { CurrencyListItem } from '@domain/models/currency.model';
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
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { CURRENCY_PERMISSIONS } from '../../currencies.permissions';
import { CURRENCY_FILTER_SPEC, CurrencyFilters } from '../../models/currency-filters.model';
import { CurrenciesApiService } from '../../services/currencies-api.service';
import { createCurrencyActions } from '../../currency-actions';
import {
  currencyColumns,
  currencyFilters,
  currencySortDefinition,
  currencyStatusLabels,
} from '../currency-list-view';

@Component({
  selector: 'app-currency-list',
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
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './currency-list.component.html',
  styleUrl: './currency-list.component.scss',
})
export class CurrencyListComponent {
  private readonly api = inject(CurrenciesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly permissionsMap = CURRENCY_PERMISSIONS;
  private readonly actions = createCurrencyActions({
    destroy: (id) => this.api.destroy(id),
    activate: (id) => this.api.activate(id),
    deactivate: (id) => this.api.deactivate(id),
  });

  private readonly list = new ListPageController<CurrencyListItem, CurrencyFilters>(
    {
      fetch: (query) => this.api.listRecords(query),
      filters: CURRENCY_FILTER_SPEC,
    },
    {
      route: this.route,
      router: this.router,
      destroyRef: this.destroyRef,
      injector: this.injector,
    },
  );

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

  readonly isFiltered = this.list.isFiltered;
  readonly statusChangingId = this.actions.statusChangingId;
  readonly statusLabels = translatedComputed(() => currencyStatusLabels(this.i18n));
  readonly columns = translatedComputed(() => currencyColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => currencyFilters(this.i18n));
  readonly sortDefinition = translatedComputed(() => currencySortDefinition(this.i18n));
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, CURRENCY_PERMISSIONS.create)
      ? this.i18n.instant('currencies.actions.create')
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
    void this.router.navigate(['/currencies/new']);
  }

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: CurrencyListItem): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, CURRENCY_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: CurrencyListItem): (string | number)[] {
    return ['/currencies', row.id];
  }

  editLink(row: CurrencyListItem): (string | number)[] {
    return ['/currencies', row.id, 'edit'];
  }

  confirmDelete(row: CurrencyListItem): void {
    this.actions.confirmDelete(row, { onSuccess: () => this.list.reload() });
  }

  changeStatus(row: CurrencyListItem): void {
    this.actions.changeStatus(row, { onSuccess: () => this.list.reload() });
  }
}
