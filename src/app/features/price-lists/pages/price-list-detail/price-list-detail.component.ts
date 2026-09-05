import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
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
} from '@shared/components/data-table/data-table.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { USER_GROUP_PERMISSIONS } from '@features/user-groups/user-groups.permissions';
import { PRICE_LIST_PERMISSIONS } from '../../price-lists.permissions';
import { PriceListsApiService } from '../../services/price-lists-api.service';
import {
  booleanChipValue,
  priceListActiveLabels,
  priceListActiveVariant,
  priceListCurrencyLabel,
  priceListTenantName,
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
 * `ENTITY_DESTINATIONS` — `variant_id` therefore renders as plain text rather
 * than a broken link.
 *
 * There is no admin create/update/delete/sync endpoint (those live on the
 * tenant guard), so the header carries navigation only.
 */
@Component({
  selector: 'app-price-list-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DataTableCellDirective,
    DataTableComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntityLinkComponent,
    LocalDateTimePipe,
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
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);
  readonly tenantLookup = inject(TenantLookup);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = PRICE_LIST_PERMISSIONS;
  /**
   * The owning group's own key. The link to `/user-groups/{id}` is gated on it
   * exactly as `app-entity-link` would gate a registered destination — see
   * `userGroupLink()`.
   */
  readonly userGroupPermissions = USER_GROUP_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<PriceList | null>(null);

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
      // No `variant` entry exists in `ENTITY_DESTINATIONS`, so this stays a
      // plain id — never a guessed route.
      key: 'variant_id',
      header: this.i18n.instant('priceLists.items.variant'),
      align: 'end',
      cell: (row) => `#${row.variant_id}`,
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

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.record.set(null);
            return EMPTY;
          }

          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.load(id)),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  backToList(): void {
    void this.router.navigate(['/price-lists']);
  }

  tenantName(record: PriceList): string {
    return priceListTenantName(record, this.tenantLookup.nameFor(record.tenant_id));
  }

  currencyLabel(record: PriceList): string {
    return priceListCurrencyLabel(record) || this.emptyValue();
  }

  userGroupLabel(record: PriceList): string {
    return record.user_group_id ? `#${record.user_group_id}` : this.emptyValue();
  }

  /**
   * The owning user group's detail route. `ENTITY_DESTINATIONS` has no
   * `user-group` entry yet, so this feature links with a plain in-feature
   * `routerLink` instead of `app-entity-link` — but it reproduces that
   * component's contract exactly: the commands are `null` unless the admin
   * holds the destination's own generated `user_groups.show` key, and the
   * template keeps the label as readable text in that case rather than hiding
   * it (CLAUDE.md relationship-navigation). Report item: register a
   * `user-group` destination and this becomes a one-line swap.
   */
  userGroupLink(record: PriceList): (string | number)[] | null {
    if (!(record.user_group_id > 0)) {
      return null;
    }
    return this.permissionService.has(
      this.session.admin()?.role,
      USER_GROUP_PERMISSIONS.show,
    )
      ? ['/user-groups', record.user_group_id]
      : null;
  }

  emptyValue(): string {
    return this.i18n.instant('priceLists.emptyValue');
  }

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    return this.api.show(id).pipe(
      tap((record) => {
        if (!record) {
          this.status.set('not-found');
          this.record.set(null);
          this.refreshing.set(false);
          return;
        }
        this.record.set(record);
        this.status.set('ready');
        this.refreshing.set(false);
      }),
      catchError((error: ApiError) => {
        this.refreshing.set(false);
        // 404 is the real contract here: `BaseController::handleShow` maps
        // `ModelNotFoundException` to a clean 404, so this surface does not
        // share the Orders/Payments 500 quirk. A 404 renders not-found; a 403
        // is a permission error the interceptor toasts; neither logs out.
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        if (!isRefresh) {
          this.status.set('error');
        }
        return of(undefined);
      }),
    );
  }
}
