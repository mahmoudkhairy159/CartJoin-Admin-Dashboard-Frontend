import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { GiftCardReconciliationRow } from '@domain/models/gift-card.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { giftCardDifferenceLabel, giftCardDifferenceLabels } from '../../gift-card-display.util';
import { GIFT_CARD_PERMISSIONS } from '../../gift-cards.permissions';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';

/** Health of one card: the primary grouping of this screen. */
export type GiftCardHealth = 'divergent' | 'healthy';

/** Client-side state filter; `all` shows both groups. */
export type GiftCardHealthFilter = GiftCardHealth | 'all';

interface GiftCardHealthGroup {
  health: GiftCardHealth;
  rows: readonly GiftCardReconciliationRow[];
}

/**
 * `GET /gift-card-reconciliation?tenantId=` — one row per gift card whose
 * ledger disagrees with its cached balance, its live reservations, or the
 * amounts allocated against orders.
 *
 * Contract facts that shape this screen:
 *
 * - The endpoint takes a single optional `tenantId` query parameter and nothing
 *   else — no filter, no sort, no pagination, no export. The tenant picker is
 *   therefore **server-side**: picking a tenant refetches the report with
 *   `?tenantId=`, and the unscoped default stays parameter-free.
 * - The health picker has no server counterpart, so it stays a **client-side
 *   filter over the rows that were fetched** — the copy says so rather than
 *   implying a second round-trip.
 * - The response `data` is still a bare array; every returned row is rendered
 *   at once.
 * - Every balance field is a 2dp money string (`bcadd($amount, '0', 2)`), shown
 *   verbatim. Nothing here is parsed into a JS number.
 * - `masked_code` is the only card identity exposed. There is **no reveal
 *   endpoint, by design**, and there is no gift-card detail route to link to.
 * - `differences[]` carries machine codes. A row with an empty array is
 *   healthy; `GiftCardReconciliationService::forTenant()` currently filters
 *   those out server-side, so the healthy group is normally empty — the
 *   grouping is still primary, because that filtering is a backend choice this
 *   screen must not bake in as an assumption.
 * - An unrecognised code renders as itself instead of vanishing: a finding this
 *   frontend does not know about is still a finding.
 */
@Component({
  selector: 'app-gift-card-reconciliation',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BidiTranslateComponent,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatSelectModule,
    TranslatePipe,
    ActionButtonComponent,
    EmptyStateComponent,
    EntityCardComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatusChipComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './gift-card-reconciliation.component.html',
  styleUrl: './gift-card-reconciliation.component.scss',
})
export class GiftCardReconciliationComponent {
  private readonly api = inject(GiftCardsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);

  private readonly loadRequest = new Subject<void>();

  readonly permissions = GIFT_CARD_PERMISSIONS;

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly rows = signal<readonly GiftCardReconciliationRow[]>([]);

  /** Highlights every row of a divergent group; the shared table applies it to row and card. */
  readonly divergentRowClass = (): string => 'gift-cards__row--divergent';

  readonly columns = translatedComputed<readonly DataTableColumn<GiftCardReconciliationRow>[]>(
    () => [
      {
        key: 'tenant_id',
        header: this.i18n.instant('giftCards.columns.tenant'),
        reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      },
      { key: 'masked_code', header: this.i18n.instant('giftCards.columns.card') },
      {
        key: 'currency_id',
        header: this.i18n.instant('giftCards.columns.currency'),
        reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      },
      {
        key: 'cached_balance',
        header: this.i18n.instant('giftCards.columns.cachedBalance'),
        align: 'end',
      },
      {
        key: 'ledger_balance',
        header: this.i18n.instant('giftCards.columns.ledgerBalance'),
        align: 'end',
      },
      {
        key: 'active_reserved',
        header: this.i18n.instant('giftCards.columns.activeReserved'),
        align: 'end',
      },
      {
        key: 'redeemed_ledger',
        header: this.i18n.instant('giftCards.columns.redeemedLedger'),
        align: 'end',
      },
      {
        key: 'redeemed_allocated',
        header: this.i18n.instant('giftCards.columns.redeemedAllocated'),
        align: 'end',
      },
      {
        key: 'restored_ledger',
        header: this.i18n.instant('giftCards.columns.restoredLedger'),
        align: 'end',
      },
      {
        key: 'restored_allocated',
        header: this.i18n.instant('giftCards.columns.restoredAllocated'),
        align: 'end',
      },
      { key: 'differences', header: this.i18n.instant('giftCards.columns.differences') },
    ],
  );

  /**
   * Server-side scope control. Deliberately **not** mirrored into the URL: this
   * is a report view, not a list, and the picker-held scope intentionally
   * resets to the cross-tenant default on reload instead of re-firing a scoped
   * request from a restored link.
   */
  private readonly tenantScope = inject(TenantScopeService);
  readonly tenantScopeLocked = this.tenantScope.isScoped;
  readonly tenantControl = new FormControl<number | null>({
    value: this.tenantScope.tenantId(),
    disabled: this.tenantScopeLocked(),
  });
  readonly healthControl = new FormControl<GiftCardHealthFilter>('all', { nonNullable: true });

  private readonly tenantFilter = toSignal(
    this.tenantControl.valueChanges.pipe(startWith(this.tenantControl.value)),
    { initialValue: this.tenantControl.value },
  );

  private readonly healthFilter = toSignal(
    this.healthControl.valueChanges.pipe(startWith(this.healthControl.value)),
    { initialValue: this.healthControl.value },
  );

  readonly differenceLabels = translatedComputed(() => giftCardDifferenceLabels(this.i18n));

  readonly healthLabels = translatedComputed<Readonly<Record<string, string>>>(() => ({
    divergent: this.i18n.instant('giftCards.reconciliation.health.divergent'),
    healthy: this.i18n.instant('giftCards.reconciliation.health.healthy'),
  }));

  readonly divergentCount = computed(
    () => this.rows().filter((row) => this.healthOf(row) === 'divergent').length,
  );

  readonly healthyCount = computed(() => this.rows().length - this.divergentCount());

  /** Tenants dropdown source for the server-side scope picker. */
  readonly tenantSource: EntitySelectSource = (query) => this.tenantsApi.listDropdown(query.search);

  /**
   * The screen's primary structure: divergent first, healthy second. Empty
   * groups are dropped so the template never renders a heading over nothing.
   * Tenant scoping already happened server-side; only health narrows here.
   */
  readonly groups = computed<readonly GiftCardHealthGroup[]>(() => {
    const wanted = this.healthFilter();

    return (['divergent', 'healthy'] as const)
      .filter((health) => wanted === 'all' || wanted === health)
      .map((health) => ({
        health,
        rows: this.rows().filter((row) => this.healthOf(row) === health),
      }))
      .filter((group) => group.rows.length > 0);
  });

  readonly visibleCount = computed(() =>
    this.groups().reduce((total, group) => total + group.rows.length, 0),
  );

  readonly isFiltered = computed(
    () => this.tenantFilter() !== null || this.healthFilter() !== 'all',
  );

  readonly isAllTenants = computed(() => this.tenantFilter() === null);

  constructor() {
    // A tenant pick is a new report, not a narrower view of the current one:
    // every change re-enters the same switchMap pipeline that owns loading,
    // error and empty handling.
    this.tenantControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.loadRequest.next();
    });

    this.loadRequest
      .pipe(
        startWith(undefined),
        switchMap(() => this.fetch()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  retry(): void {
    this.loadRequest.next();
  }

  clearFilters(): void {
    if (!this.tenantScopeLocked()) {
      this.tenantControl.setValue(null);
    }
    this.healthControl.setValue('all');
  }

  /** A card reconciles cleanly exactly when it reports no differences. */
  healthOf(row: GiftCardReconciliationRow): GiftCardHealth {
    return (row.differences?.length ?? 0) > 0 ? 'divergent' : 'healthy';
  }

  /** Unknown codes fall back to the raw code rather than disappearing. */
  differenceLabel(code: string): string {
    return giftCardDifferenceLabel(this.differenceLabels(), code);
  }

  tenantName(tenantId: number): string {
    return this.tenantLookup.nameFor(tenantId) ?? `#${tenantId}`;
  }

  currencyName(row: GiftCardReconciliationRow): string {
    return this.currencyLookup.nameWithIdFor(row.currency_id) ?? `#${row.currency_id}`;
  }

  /** `public_id` is unique per tenant; the pair is the row's identity. */
  rowKey(row: GiftCardReconciliationRow): string {
    return `${row.tenant_id}|${row.public_id}`;
  }

  emptyValue(): string {
    return this.i18n.instant('giftCards.emptyValue');
  }

  private fetch() {
    this.status.set('loading');
    // `undefined`, not `null`: `toQueryParams` drops the key entirely so the
    // unscoped report is requested without a `tenantId=` parameter at all.
    const tenantId = this.tenantControl.value ?? undefined;

    return this.api.reconciliation(tenantId).pipe(
      tap((rows) => {
        this.rows.set(rows ?? []);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.errorMessage.set(error.message || 'errors.generic');
        this.rows.set([]);
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
