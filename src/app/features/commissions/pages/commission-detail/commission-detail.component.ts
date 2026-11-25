import { formatMoney } from '@shared/utils/money-format';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { CommissionStatus } from '@domain/enums/commission-status';
import { Commission } from '@domain/models/commission.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { EntityLabelComponent } from '@shared/components/entity-label/entity-label.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { createDetailPage } from '@shared/utils/detail-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { VendorLookup } from '@shared/utils/vendor-lookup';
import {
  commissionIsPercentageBased,
  commissionResolutionSourceLabel,
  commissionStatusLabels,
  commissionStatusVariant,
} from '../../commission-display.util';
import { COMMISSION_PERMISSIONS } from '../../commissions.permissions';
import { CommissionsApiService } from '../../services/commissions-api.service';

/**
 * Read-only commission detail. `GET /commissions/{id}` (admin surface)
 * eager-loads vendor/order/order-item, so vendor and order numbers render as
 * readable references; the tenant and currency names come from the
 * session-cached dropdowns (Constraint 4: no tenant object is serialised).
 *
 * `abort(404)` here emits a **bare `{"message": "…"}`** — not the
 * `{data, success, statusCode}` envelope — which the error interceptor still
 * surfaces as `statusCode: 404`. That renders the not-found state and never ends
 * the session (CLAUDE.md hard rule 3).
 *
 * There is no edit, no delete and no action of any kind: commissions are written
 * by the capture pipeline and are immutable. The only related write —
 * recording a compensating adjustment — is a separate resource, so the header
 * links to the adjustment form pre-scoped rather than pretending to mutate this
 * record.
 *
 * No `app-detail-tabs`: there is no admin list endpoint filtered by a commission
 * id except `commission-adjustments?orderItemCommissionId=`, and that tab is
 * offered as a link (the adjustment ledger is its own route) rather than an
 * embedded table, because no `commission` entity destination exists to link back
 * from. Registering the relationship is an orchestrator decision — see report.
 */
@Component({
  selector: 'app-commission-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    RelativeDateComponent,
    DetailSectionComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityLabelComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    InfoCardComponent,
    JsonViewerComponent,
    StatusChipComponent,
  ],
  templateUrl: './commission-detail.component.html',
  styleUrl: './commission-detail.component.scss',
})
export class CommissionDetailComponent {
  readonly formatMoney = formatMoney;
  private readonly api = inject(CommissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);
  readonly vendorLookup = inject(VendorLookup);

  readonly permissions = COMMISSION_PERMISSIONS;

  private readonly detail = createDetailPage<Commission>({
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

  readonly statusLabels = translatedComputed(() => commissionStatusLabels(this.i18n));
  readonly statusVariant = commissionStatusVariant;

  /** A commission row has no name of its own — the order it sits on is its
   * readable identity; the muted `#id` is the documented fallback. */
  readonly title = computed(() => {
    const current = this.record();
    if (!current) {
      return '';
    }
    return current.order_number ?? `#${current.id}`;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? current.commission_amount : '';
  });

  /**
   * A settled commission is immutable in the capture pipeline — but note the
   * adjustment path has **no** settled check (Constraint 13), so the banner is
   * informational, not a block.
   */
  readonly isSettled = computed(() => this.record()?.status === CommissionStatus.SETTLED);

  /** Labels for the keys the trace is known to carry; unknown keys humanize. */
  readonly traceLabels = translatedComputed<Readonly<Record<string, string>>>(() => ({
    rule_id: this.i18n.instant('commissions.trace.ruleId'),
    source: this.i18n.instant('commissions.trace.source'),
    rate: this.i18n.instant('commissions.trace.rate'),
  }));

  backToList(): void {
    void this.router.navigate(['/commissions']);
  }

  /** Pre-scopes the adjustment form to this commission, tenant and vendor. */
  recordAdjustment(): void {
    const current = this.record();
    if (!current) {
      return;
    }

    void this.router.navigate(['/commission-adjustments', 'new'], {
      queryParams: {
        tenantId: current.tenant_id,
        vendorId: current.vendor_id,
        currencyId: current.currency_id,
        orderItemCommissionId: current.id,
      },
    });
  }

  /** Payload name first, session-cached dropdown second, muted `#id` last. */
  vendorLabel(record: Commission): string | null {
    return record.vendor_name ?? this.vendorLookup.nameFor(record.vendor_id) ?? null;
  }

  /** Session-cached tenant name; `null` hands the label the muted `#id`. */
  tenantLabel(record: Commission): string | null {
    return this.tenantLookup.nameFor(record.tenant_id) ?? null;
  }

  /** `order_number` rides the admin surface's `order:id,order_number` load. */
  orderLabel(record: Commission): string | null {
    return record.order_number ?? null;
  }

  /**
   * Checkout-snapshot label from `order_items` — `Product · Variant` when the
   * admin show eager-loads the item. `null` degrades to the muted
   * `#order_item_id` via `app-entity-label`.
   */
  orderItemName(record: Commission): string | null {
    const parts = [record.product_name, record.variant_name]
      .map((part) => part?.trim())
      .filter((part): part is string => !!part);
    return parts.length > 0 ? parts.join(' · ') : null;
  }

  /** Plain display name — the muted `#id` comes from the shared label treatment. */
  currencyLabel(record: Commission): string | null {
    return this.currencyLookup.nameFor(record.currency_id) ?? null;
  }

  /**
   * Currency CODE for money suffixes — the admin show eager-loads the
   * currency, so the payload code leads and the cached dropdown's display
   * name is the offline fallback. `null` hides the suffix.
   */
  currencyCode(record: Commission): string | null {
    return record.currency_code?.trim() || this.currencyLookup.nameFor(record.currency_id) || null;
  }

  resolutionSourceLabel(record: Commission): string {
    return commissionResolutionSourceLabel(record.resolution_source, this.i18n);
  }

  /** `commission_percentage !== null`, never `commission_type` (Constraint 9). */
  isPercentageBased = commissionIsPercentageBased;

  rateLabel(record: Commission): string {
    return commissionIsPercentageBased(record)
      ? `${record.commission_percentage}%`
      : record.commission_value;
  }
}
