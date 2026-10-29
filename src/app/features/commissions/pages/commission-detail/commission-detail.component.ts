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
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { JsonViewerComponent } from '@shared/components/json-viewer/json-viewer.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { CurrencyLookup } from '@shared/utils/currency-lookup';
import { createDetailPage } from '@shared/utils/detail-page';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import {
  commissionIsPercentageBased,
  commissionResolutionSourceLabel,
  commissionStatusLabels,
  commissionStatusVariant,
} from '../../commission-display.util';
import { COMMISSION_PERMISSIONS } from '../../commissions.permissions';
import { CommissionsApiService } from '../../services/commissions-api.service';

/**
 * Read-only commission detail. `GET /commissions/{id}` runs
 * `OrderItemCommission::find()` with **no eager loading at all**, so the tenant
 * and currency names come from the session-cached dropdowns and the vendor stays
 * an id (Constraint 4).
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
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityCardComponent,
    EntityLinkComponent,
    HasPermissionDirective,
    JsonViewerComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './commission-detail.component.html',
  styleUrl: './commission-detail.component.scss',
})
export class CommissionDetailComponent {
  private readonly api = inject(CommissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);
  readonly currencyLookup = inject(CurrencyLookup);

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

  readonly title = computed(() => {
    const current = this.record();
    return current ? `#${current.id}` : '';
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

  tenantName(record: Commission): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  currencyName(record: Commission): string {
    return this.currencyLookup.nameWithIdFor(record.currency_id) ?? `#${record.currency_id}`;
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

  emptyValue(): string {
    return this.i18n.instant('commissions.emptyValue');
  }
}
