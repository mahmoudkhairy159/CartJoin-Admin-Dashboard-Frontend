import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Payment } from '@domain/models/payment.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { EntityType } from '@shared/utils/entity-destinations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { PAYMENT_PERMISSIONS } from '../../payments.permissions';
import { PaymentsApiService } from '../../services/payments-api.service';
import {
  paymentIsInvoiceLevel,
  paymentOrderLabel,
  paymentProviderLabels,
  paymentStatusLabels,
  paymentStatusVariant,
} from '../../payment-display.util';

/**
 * Read-only payment detail. `GET /payments/{payment}` eager-loads
 * `order` (number + owner) and `currency`, so the overview renders from the
 * **one** show response. Related lists (order, tenant) link out — a payment
 * has no child collections of its own.
 *
 * There is no admin approve/reject/refund endpoint (those live on the tenant
 * guard), so the header carries navigation only.
 */
@Component({
  selector: 'app-payment-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityCardComponent,
    EntityLinkComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './payment-detail.component.html',
  styleUrl: './payment-detail.component.scss',
})
export class PaymentDetailComponent {
  private readonly api = inject(PaymentsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = PAYMENT_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Payment | null>(null);

  readonly statusLabels = translatedComputed(() => paymentStatusLabels(this.i18n));
  readonly providerLabels = translatedComputed(() => paymentProviderLabels(this.i18n));

  readonly statusVariant = paymentStatusVariant;

  readonly title = computed(() => {
    const current = this.record();
    return current ? (current.provider_transaction_id ?? `#${current.id}`) : '';
  });

  /**
   * The owning order's number, or the invoice-level label when `order_id` is
   * null (079-multi-vendor-checkout) — never `#null`.
   */
  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? paymentOrderLabel(current, this.i18n) : '';
  });

  /**
   * `relatedDetailTabs` returns no tabs for a null/invalid id, so a
   * checkout-originated payment simply shows no Order-scoped tabs. There is no
   * invoice-scoped equivalent: PAY-OPEN-1 — `Admin\PaymentResource` omits
   * `invoice_id`, so the parent invoice is unknown on this surface.
   */
  readonly relatedTabs = computed(() => relatedDetailTabs('order', this.record()?.order_id));

  /** Single-tab descriptor — payments have no child collections of their own. */
  readonly overviewTabs: readonly DetailTabDescriptor[] = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];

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
    void this.router.navigate(['/payments']);
  }

  tenantName(record: Payment): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  /** True when the payment charges the umbrella invoice, not a single order. */
  isInvoiceLevel = paymentIsInvoiceLevel;

  orderNumber(record: Payment): string {
    return paymentOrderLabel(record, this.i18n);
  }

  providerLabel(record: Payment): string {
    return this.providerLabels()[record.provider] ?? record.provider;
  }

  currencyName(record: Payment): string {
    return (
      record.currency?.name?.trim() ||
      (record.currency_id ? `#${record.currency_id}` : this.emptyValue())
    );
  }

  emptyValue(): string {
    return this.i18n.instant('payments.emptyValue');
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
        // 404 is the contract; 500 is what the backend actually returns today
        // for an unknown id (`findOrFail`'s ModelNotFoundException has no
        // renderer in `bootstrap/app.php` for this guard). Both mean "no such
        // payment" here, so both render the not-found state instead of a
        // crash screen. See admin-dashboard-frontend-documentation/features/payments.md.
        if (error.statusCode === 404 || error.statusCode === 500) {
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
