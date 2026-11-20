import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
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
import { GiftCardOverviewPage, GiftCardsApiService } from '../../services/gift-cards-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
  DataTablePageEvent,
} from '@shared/components/data-table/data-table.component';
import { translatedComputed } from '@core/i18n/translated-computed';
import { I18nService } from '@core/i18n/i18n.service';

const FIRST_PAGE: DataTablePageEvent = { page: 1, per_page: 15 };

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

  private readonly loadRequest = new Subject<DataTablePageEvent>();
  private query = FIRST_PAGE;

  readonly permissions = GIFT_CARD_PERMISSIONS;

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly page = signal<Paginated<GiftCardLiabilityRow> | null>(null);
  readonly summary = signal<GiftCardOverviewPage['summary'] | null>(null);
  readonly rows = computed(() => this.page()?.items ?? []);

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

  constructor() {
    toObservable(this.tenantScope.tenantId)
      .pipe(
        switchMap((tenantId) => {
          this.query = FIRST_PAGE;
          this.page.set(null);
          this.summary.set(null);
          return this.loadRequest.pipe(
            startWith(this.query),
            switchMap((query) => this.fetch(query, tenantId ?? undefined)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  applyPage(query: DataTablePageEvent): void {
    this.query = query;
    this.loadRequest.next(query);
  }

  retry(): void {
    this.loadRequest.next(this.query);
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

  private fetch({ page, per_page: perPage }: DataTablePageEvent, tenantId?: number) {
    this.status.set('loading');

    return this.api.overview(page, perPage, tenantId).pipe(
      tap((response) => {
        this.page.set(response ? { items: response.rows, pagination: response.pagination } : null);
        this.summary.set(response?.summary ?? null);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.errorMessage.set(error.message || 'errors.generic');
        this.page.set(null);
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
