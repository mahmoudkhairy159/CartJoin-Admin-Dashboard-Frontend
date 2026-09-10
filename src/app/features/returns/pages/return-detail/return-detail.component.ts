import { NgTemplateOutlet } from '@angular/common';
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
import {
  ReturnItem,
  ReturnRequest,
  ReturnShipment,
  ReturnStatusHistoryEntry,
} from '@domain/models/return.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import {
  returnItemConditionLabels,
  returnRefundMethodLabels,
  returnStatusLabels,
  returnStatusVariant,
  vendorRecommendationVariant,
  vendorReturnRecommendationLabels,
} from '@features/returns/return-display.util';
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
import { actorLabelKey, resolveActorEntityType } from '@shared/utils/actor-label';
import { EntityType } from '@shared/utils/entity-destinations';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { RETURN_PERMISSIONS } from '../../returns.permissions';
import { ReturnsApiService } from '../../services/returns-api.service';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { DataTableColumn, DataTableComponent } from '@shared/components/data-table/data-table.component';

/**
 * Read-only return-request (RMA) detail. `GET /returns/{return}` eager-loads
 * `items`, `shipments` and `statusHistory` (Constraint 1), so every tab
 * renders from the **one** show response — complete embedded collections,
 * not partial API pages (CLAUDE.md "Relationship navigation").
 *
 * There is no admin approve/reject/receive/restock/refund endpoint
 * (tenant-guard operations), so the header carries navigation only —
 * **no action buttons of any kind**.
 */
@Component({
  selector: 'app-return-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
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
    DataTableCellDirective,
    DataTableComponent,
  ],
  templateUrl: './return-detail.component.html',
  styleUrl: './return-detail.component.scss',
})
export class ReturnDetailComponent {
  private readonly api = inject(ReturnsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = RETURN_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<ReturnRequest | null>(null);

  readonly statusLabels = translatedComputed(() => returnStatusLabels(this.i18n));
  readonly refundMethodLabels = translatedComputed(() => returnRefundMethodLabels(this.i18n));
  readonly conditionLabels = translatedComputed(() => returnItemConditionLabels(this.i18n));
  readonly vendorRecommendationLabels = translatedComputed(() =>
    vendorReturnRecommendationLabels(this.i18n),
  );

  readonly statusVariant = returnStatusVariant;
  readonly recommendationVariant = vendorRecommendationVariant;

  /**
   * `undefined` (unloaded, list-only) vs `[]` (genuinely empty, show-only)
   * both render as "no lines" here — the detail page always issues its own
   * `show` call, so `undefined` never actually reaches this component.
   */
  readonly items = computed<readonly ReturnItem[]>(() => this.record()?.items ?? []);

  readonly itemColumns = translatedComputed<readonly DataTableColumn<ReturnItem>[]>(() => [
    { key: 'order_item_id', header: this.i18n.instant('returns.detail.items.orderItem') },
    { key: 'quantity_requested', header: this.i18n.instant('returns.detail.items.requested'), align: 'end' },
    { key: 'quantity_received', header: this.i18n.instant('returns.detail.items.received'), align: 'end' },
    { key: 'condition', header: this.i18n.instant('returns.detail.items.condition') },
    { key: 'restock', header: this.i18n.instant('returns.detail.items.restock') },
    { key: 'vendor_recommendation', header: this.i18n.instant('returns.detail.items.vendorRecommendation') },
  ]);
  readonly shipments = computed<readonly ReturnShipment[]>(() => this.record()?.shipments ?? []);
  /**
   * The relation carries no explicit ordering server-side — sorted here by
   * `created_at` then `id`, newest first.
   */
  readonly history = computed<readonly ReturnStatusHistoryEntry[]>(() =>
    [...(this.record()?.status_history ?? [])].sort((a, b) => {
      const byDate = (b.created_at ?? '').localeCompare(a.created_at ?? '');
      return byDate !== 0 ? byDate : b.id - a.id;
    }),
  );

  readonly title = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.return_number;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) return '';
    return this.tenantLookup.nameFor(current.tenant_id) ?? `#${current.tenant_id}`;
  });

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'returns.detail.tabs.items',
      icon: 'ri-shopping-bag-line',
      count: this.items().length,
    },
    {
      id: 'shipments',
      labelKey: 'returns.detail.tabs.shipments',
      icon: 'ri-truck-line',
      count: this.shipments().length,
    },
    {
      id: 'timeline',
      labelKey: 'returns.detail.tabs.timeline',
      icon: 'ri-time-line',
      count: this.history().length,
    },
  ]);

  readonly relatedTabs = computed(() => relatedDetailTabs('order', this.record()?.order_id));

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
    void this.router.navigate(['/returns']);
  }

  tenantName(record: ReturnRequest): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  refundMethodLabel(record: ReturnRequest): string {
    if (record.refund_method === null || record.refund_method === undefined) {
      return this.emptyValue();
    }
    return this.refundMethodLabels()[record.refund_method] ?? String(record.refund_method);
  }

  conditionLabel(item: ReturnItem): string {
    return this.conditionLabels()[item.condition] ?? String(item.condition);
  }

  vendorRecommendationLabel(item: ReturnItem): string | null {
    if (item.vendor_recommendation === null || item.vendor_recommendation === undefined) {
      return null;
    }
    return this.vendorRecommendationLabels()[item.vendor_recommendation] ?? null;
  }

  historyStatusLabel(value: number | null): string {
    if (value === null || value === undefined) {
      return this.emptyValue();
    }
    return this.statusLabels()[value] ?? String(value);
  }

  /**
   * `approved_by_type`/`changed_by_type` arrive as a raw PHP fully-qualified
   * class name (mirrors Orders/Refunds actor payloads) — only the four kinds
   * with an implemented detail route become links; the raw class name is
   * never rendered (CLAUDE.md, `actor-label`).
   */
  actorType(type: string | null | undefined): EntityType | null {
    return resolveActorEntityType(type);
  }

  /**
   * The payload carries the actor's **id only** — no name — so the best
   * available label is "kind #id". An unrecognised or absent kind degrades to
   * a neutral string rather than echoing the namespace.
   */
  actorLabel(type: string | null | undefined, id: number | null | undefined): string {
    if (!type) {
      return this.i18n.instant('returns.detail.timeline.systemActor');
    }
    const labelKey = actorLabelKey(type, 'returns.actors');
    if (!labelKey) {
      return id
        ? `${this.i18n.instant('returns.actors.unknown')} #${id}`
        : this.i18n.instant('returns.detail.timeline.systemActor');
    }
    const name = this.i18n.instant(labelKey);
    return id ? `${name} #${id}` : name;
  }

  historyActorLabel(entry: ReturnStatusHistoryEntry): string {
    return this.actorLabel(entry.changed_by_type, entry.changed_by_id);
  }

  emptyValue(): string {
    return this.i18n.instant('returns.emptyValue');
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
        // 404 is the contract — either the plain `abort(404)` body
        // (Constraint 6, no envelope) or the route-not-found envelope from a
        // non-numeric segment (Constraint 9). Both render not-found, never a
        // crash screen and never a logout.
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
