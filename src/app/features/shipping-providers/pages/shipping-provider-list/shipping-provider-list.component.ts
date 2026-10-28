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
import { ShippingProvider } from '@domain/models/shipping-provider.model';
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
import { SHIPPING_PROVIDER_PERMISSIONS } from '../../shipping-providers.permissions';
import {
  SHIPPING_PROVIDER_FILTER_SPEC,
  ShippingProviderFilters,
} from '../../models/shipping-provider-filters.model';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import { createShippingProviderActions } from '../../shipping-provider-actions';
import {
  shippingProviderBooleanLabels,
  shippingProviderCapabilityVariant,
  shippingProviderColumns,
  shippingProviderFilters,
  shippingProviderSortDefinition,
  shippingProviderStatusLabels,
} from '../shipping-provider-list-view';

@Component({
  selector: 'app-shipping-provider-list',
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
  templateUrl: './shipping-provider-list.component.html',
  styleUrl: './shipping-provider-list.component.scss',
})
export class ShippingProviderListComponent {
  private readonly api = inject(ShippingProvidersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly permissionsMap = SHIPPING_PROVIDER_PERMISSIONS;
  private readonly actions = createShippingProviderActions({
    destroy: (id) => this.api.destroy(id),
  });

  private readonly list = new ListPageController<ShippingProvider, ShippingProviderFilters>(
    {
      fetch: (query) => this.api.listRecords(query),
      filters: SHIPPING_PROVIDER_FILTER_SPEC,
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
  readonly statusLabels = translatedComputed(() => shippingProviderStatusLabels(this.i18n));
  readonly booleanLabels = translatedComputed(() => shippingProviderBooleanLabels(this.i18n));
  /** A missing capability is gray, not rose — it is not an error state. */
  readonly capabilityVariant = shippingProviderCapabilityVariant;
  readonly columns = translatedComputed(() => shippingProviderColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => shippingProviderFilters(this.i18n));
  readonly sortDefinition = translatedComputed(() => shippingProviderSortDefinition(this.i18n));
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, SHIPPING_PROVIDER_PERMISSIONS.create)
      ? this.i18n.instant('shippingProviders.actions.create')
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
    void this.router.navigate(['/shipping-providers/new']);
  }

  /** Whole-row destination; null when the admin lacks the show permission that gates View. */
  readonly rowLinkFor = (row: ShippingProvider): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, this.permissionsMap.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: ShippingProvider): (string | number)[] {
    return ['/shipping-providers', row.id];
  }

  editLink(row: ShippingProvider): (string | number)[] {
    return ['/shipping-providers', row.id, 'edit'];
  }

  confirmDelete(row: ShippingProvider): void {
    this.actions.confirmDelete(row, { onSuccess: () => this.list.reload() });
  }
}
