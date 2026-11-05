import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { Paginated } from '@core/models/paginated.model';
import { PriceList, PriceListItem } from '@domain/models/price-list.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';

import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { PRICE_LIST_PERMISSIONS } from '../../price-lists.permissions';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import {
  booleanChipValue,
  priceListActiveLabels,
  priceListActiveVariant,
  priceListCurrencyLabel,
} from '../../price-list-display.util';

/**
 * Read-only price-list detail. `GET /price-lists/{id}` eager-loads
 * `['tenant','currency','items']`, so the overview and the items table both
 * render from the **one** show response.
 *
 * The items relation is serialized **whole** — it is not an API page — so it is
 * rendered as a paginator-less table over the embedded set. Simulating
 * pagination over it (or refetching it through a non-existent endpoint) is
 * forbidden by the relationship-navigation rules; there is no
 * `/price-list-items` route on this guard.
 *
 * `app-related-ids-table` is deliberately *not* used for the items: it links
 * every row through an `EntityType`, and a product variant has no entry in
 * `ENTITY_DESTINATIONS` — the variant renders as the shared name+ID label
 * (`variant_name`/`variant_sku` from the admin show enrichment, muted
 * `#variant_id` meta), never as a link.
 *
 * The user group is a registered `user-group` destination, so its link goes
 * through `app-entity-link` — the component gates the anchor on the
 * destination's own generated `user_groups.show` key, and the label degrades
 * to the muted `#id` (the payload carries no group name).
 *
 * There is no admin create/update/delete/sync endpoint (those live on the
 * tenant guard), so the header carries navigation only.
 */
@Component({
  selector: 'app-price-list-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    DetailSectionComponent,
    TechnicalDetailsComponent,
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
    EntityLabelComponent,
    EntityLinkComponent,
    InfoCardComponent,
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

  readonly permissions = PRICE_LIST_PERMISSIONS;

  private readonly detail = createDetailPage<PriceList>({
    route: this.route,
    fetch: (id) => this.api.show(id),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly activeLabels = translatedComputed(() => priceListActiveLabels(this.i18n));
  readonly chipValue = booleanChipValue;
  readonly activeVariant = priceListActiveVariant;

  readonly title = computed(() => this.record()?.name ?? '');

  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? priceListCurrencyLabel(current) : '';
  });

  /**
   * The complete embedded relation, presented as a single non-paginated page.
   * `per_page` mirrors the row count so nothing in the shared table implies a
   * server page boundary that does not exist.
   */
  readonly items = computed<Paginated<PriceListItem>>(() => {
    const rows = [...(this.record()?.items ?? [])];
    return {
      items: rows,
      pagination: {
        total: rows.length,
        per_page: Math.max(rows.length, 1),
        current_page: 1,
        last_page: 1,
        from: rows.length ? 1 : null,
        to: rows.length || null,
      },
    };
  });

  readonly itemColumns = translatedComputed<readonly DataTableColumn<PriceListItem>[]>(() => [
    { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
    {
      // No `variant` entry exists in `ENTITY_DESTINATIONS`, so the projected
      // cell template renders the shared name+ID label — never a guessed
      // route. `variant_name`/`variant_sku` ride the admin show enrichment.
      key: 'variant_id',
      header: this.i18n.instant('priceLists.items.variant'),
      align: 'end',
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

  /**
   * Overview plus the embedded items tab. There is **no** lazy related-list
   * tab here: the only relationship this module exposes runs the other way
   * (`?userGroupId=` on the price-list index), and `PriceListItemFilter` has no
   * admin route to back a server-filtered items list.
   */
  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'priceLists.detail.tabs.items',
      icon: 'ri-list-check-2',
      count: this.items().items.length,
    },
  ]);

  backToList(): void {
    void this.router.navigate(['/price-lists']);
  }

  /** Owning tenant name; `null` → muted `#id` via the shared label treatment. */
  tenantLabel(record: PriceList): string | null {
    return (
      record.tenant?.name?.trim() || this.tenantLookup.nameFor(record.tenant_id)?.trim() || null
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
