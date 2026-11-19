import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import {
  Subject,
  catchError,
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { PriceList, PriceListItem } from '@domain/models/price-list.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
  DataTablePageEvent,
} from '@shared/components/data-table/data-table.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';

import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import {
  priceListCurrencyLabel,
  priceListState,
  priceListStateLabels,
  priceListStateVariant,
} from '../../price-list-display.util';

type ItemPageState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; page: Paginated<PriceListItem> }
  | { status: 'error'; message: string };

@Component({
  selector: 'app-price-list-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    DetailSectionComponent,
    SummaryStripComponent,
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    EntityLabelComponent,
    EntityLinkComponent,
    InfoCardComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './price-list-detail.component.html',
  styleUrl: './price-list-detail.component.scss',
})
export class PriceListDetailComponent {
  private readonly api = inject(PriceListsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly detail = createDetailPage<PriceList>({
    route: this.route,
    fetch: (id) => this.api.showSummary(id),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly stateLabels = translatedComputed(() => priceListStateLabels(this.i18n));
  readonly stateFor = priceListState;
  readonly stateVariant = priceListStateVariant;

  readonly title = computed(() => this.record()?.name ?? '');

  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? priceListCurrencyLabel(current) : '';
  });

  private readonly reloadItemsRequest = new Subject<void>();
  private readonly itemQuery = this.route.queryParamMap.pipe(
    map((params) => ({
      active: params.get('tab') === 'items',
      page: positiveIntegerQueryValue(params.get('page')) ?? 1,
      perPage: Math.min(100, positiveIntegerQueryValue(params.get('per_page')) ?? 10),
    })),
    distinctUntilChanged(
      (previous, next) =>
        previous.active === next.active &&
        previous.page === next.page &&
        previous.perPage === next.perPage,
    ),
  );

  readonly itemPageState = toSignal(
    combineLatest([
      toObservable(computed(() => this.record()?.id)),
      this.itemQuery,
      this.reloadItemsRequest.pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([id, query]) => {
        if (!id || !query.active) return of<ItemPageState>({ status: 'idle' });

        return this.api.listItems(id, query.page, query.perPage).pipe(
          tap((page) => {
            if (page && query.page > page.pagination.last_page) {
              this.applyItemsPage({ page: page.pagination.last_page, per_page: query.perPage });
            }
          }),
          map((page): ItemPageState =>
            page ? { status: 'ready', page } : { status: 'error', message: 'errors.generic' },
          ),
          catchError((error: ApiError) =>
            of<ItemPageState>({ status: 'error', message: error.message || 'errors.generic' }),
          ),
          startWith<ItemPageState>({ status: 'loading' }),
        );
      }),
    ),
    { initialValue: { status: 'idle' } as ItemPageState },
  );

  readonly itemsCount = computed(() => {
    const state = this.itemPageState();
    return state.status === 'ready'
      ? state.page.pagination.total
      : (this.record()?.items_count ?? this.record()?.items?.length ?? null);
  });

  readonly itemColumns = translatedComputed<readonly DataTableColumn<PriceListItem>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'variant_id',
      header: this.i18n.instant('priceLists.items.variant'),
      align: 'start',
    },
    {
      key: 'price',
      header: this.i18n.instant('priceLists.items.price'),
      align: 'end',
      // Raw model attribute — rendered verbatim, never parsed to a number.
      cell: (row) => row.price,
    },
    {
      key: 'min_quantity',
      header: this.i18n.instant('priceLists.items.minQuantity'),
      align: 'end',
      cell: (row) => row.min_quantity,
    },
  ]);

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'priceLists.detail.tabs.items',
      icon: 'ri-list-check-2',
      count: this.itemsCount(),
    },
  ]);

  reloadItems(): void {
    this.reloadItemsRequest.next();
  }

  applyItemsPage({ page, per_page }: DataTablePageEvent): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page, per_page },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  backToList(): void {
    void this.router.navigate(['/price-lists']);
  }

  tenantLabel(record: PriceList): string | null {
    return (
      record.tenant_name?.trim() ||
      record.tenant?.name?.trim() ||
      this.tenantLookup.nameFor(record.tenant_id)?.trim() ||
      null
    );
  }

  /** Bare currency code; `null` → muted `#id` via the shared label treatment. */
  currencyLabel(record: PriceList): string | null {
    return record.currency_code?.trim() || null;
  }

  /**
   * Readable variant label for an item row: the admin show enrichment's
   * `variant_name`, falling back to `variant_sku`; `null` hands the shared
   * label the muted `#variant_id`.
   */
  variantLabel(item: PriceListItem): string | null {
    return item.variant_name?.trim() || item.variant_sku?.trim() || null;
  }

  emptyValue(): string {
    return this.i18n.instant('priceLists.emptyValue');
  }
}
