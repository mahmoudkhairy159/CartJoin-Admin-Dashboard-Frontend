import { toSignal } from '@angular/core/rxjs-interop';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { GiftCardLiabilityRow } from '@domain/models/gift-card.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatCardComponent } from '@shared/components/stat-card/stat-card.component';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { GIFT_CARD_PERMISSIONS } from '../../gift-cards.permissions';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { translatedComputed } from '@core/i18n/translated-computed';
import { I18nService } from '@core/i18n/i18n.service';

/**
 * `GET /gift-card-overview` — outstanding gift-card liability, grouped by
 * `(tenant_id, currency_id)`.
 *
 * Structural consequences of the contract (see `gift-cards.md`):
 *
 * - The controller method takes **no request object**, so there is no filter,
 *   no sort, no pagination and no export. No `ListPageController`, no
 *   `app-data-table` pager, no `app-filter-bar`, no export button.
 * - The response `data` is a **bare array**; the whole report arrives at once
 *   and is rendered at once.
 * - `liability` is `SUM(current_balance)` over a `DECIMAL(10,2)` column — a
 *   money string rendered verbatim. It is never summed across rows: rows are
 *   grouped per currency, so a cross-currency total would be nonsense.
 * - `tenant_id` and `currency_id` are bare ids, resolved through the cached
 *   session lookups and linked to their detail routes.
 */
@Component({
  selector: 'app-gift-card-overview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatCardComponent,
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './gift-card-overview.component.html',
  styleUrl: './gift-card-overview.component.scss',
})
export class GiftCardOverviewComponent {
  private readonly i18n = inject(I18nService);
  readonly tenantScope = inject(TenantScopeService);
  private readonly api = inject(GiftCardsApiService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);
  private readonly currencyCodes = toSignal(
    inject(CurrencyLookupService)
      .codes()
      .pipe(catchError(() => of(new Map<number, string>()))),
    { initialValue: new Map<number, string>() },
  );

  private readonly loadRequest = new Subject<void>();

  readonly permissions = GIFT_CARD_PERMISSIONS;

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly rows = signal<readonly GiftCardLiabilityRow[]>([]);

  readonly columns = translatedComputed<readonly DataTableColumn<GiftCardLiabilityRow>[]>(() => [
    {
      key: 'tenant_id',
      header: this.i18n.instant('giftCards.columns.tenant'),
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      referenceName: (row) => this.tenantLookup.nameFor(row.tenant_id) ?? null,
    },
    {
      key: 'currency_id',
      header: this.i18n.instant('giftCards.columns.currency'),
      reference: (row) => ({ type: 'currency' as const, id: row.currency_id }),
      referenceName: (row) => this.currencyName(row),
    },
    { key: 'cards', header: this.i18n.instant('giftCards.columns.cards'), align: 'end' },
    { key: 'liability', header: this.i18n.instant('giftCards.columns.liability'), align: 'end' },
  ]);

  /** Distinct tenants represented in the report — a count, not money. */
  readonly tenantCount = computed(() => new Set(this.rows().map((row) => row.tenant_id)).size);

  /** Distinct currencies represented — the reason liability is never totalled. */
  readonly currencyCount = computed(() => new Set(this.rows().map((row) => row.currency_id)).size);

  /**
   * Total outstanding **cards**. `cards` is `COUNT(*)`, an integer, so summing
   * it is legitimate — unlike `liability`, which is money and stays a string.
   * `Number(...)` is applied defensively because a raw `selectRaw` count can
   * arrive as a numeric string from some drivers; it is never applied to money.
   */
  readonly cardCount = computed(() =>
    this.rows().reduce((total, row) => total + (Number(row.cards) || 0), 0),
  );

  constructor() {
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

  tenantName(row: GiftCardLiabilityRow): string {
    return this.tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`;
  }

  currencyName(row: GiftCardLiabilityRow): string {
    return (
      this.currencyCodes().get(row.currency_id) ??
      this.currencyLookup.nameFor(row.currency_id) ??
      `#${row.currency_id}`
    );
  }

  currencyCode(row: GiftCardLiabilityRow): string | null {
    return this.currencyCodes().get(row.currency_id) ?? null;
  }

  /** Stable key: the response is grouped by exactly this pair. */
  rowKey(row: GiftCardLiabilityRow): string {
    return `${row.tenant_id}|${row.currency_id}`;
  }

  private fetch() {
    this.status.set('loading');

    return this.api.overview().pipe(
      tap((rows) => {
        const tenantId = this.tenantScope.tenantId();
        this.rows.set(
          (rows ?? []).filter((row) => tenantId === null || row.tenant_id === tenantId),
        );
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        // A 403 is toasted centrally by the error interceptor (and the route is
        // already gated by `permissionGuard`, which sends an unpermitted admin
        // to `/forbidden`). Either way a failed report is never a session error
        // and never signs the admin out. There is no 404 and no 422 here.
        this.errorMessage.set(error.message || 'errors.generic');
        this.rows.set([]);
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
