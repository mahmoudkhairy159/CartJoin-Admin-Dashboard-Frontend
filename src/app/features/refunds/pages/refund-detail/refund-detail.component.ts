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
import { MatExpansionModule } from '@angular/material/expansion';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Refund, RefundItemLine, RefundStatusHistoryEntry } from '@domain/models/refund.model';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import {
  refundDestinationLabels,
  refundStatusLabels,
  refundStatusVariant,
} from '@features/refunds/pages/refund-list-view';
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
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { REFUND_PERMISSIONS } from '../../refunds.permissions';
import { RefundsApiService } from '../../services/refunds-api.service';

/**
 * Read-only refund detail. `GET /refunds/{refund}` eager-loads `items` and
 * `statusHistory`, so every tab renders from the **one** show response —
 * complete embedded collections, not partial API pages (CLAUDE.md
 * "Relationship navigation").
 *
 * There is no admin settle/withdraw endpoint (tenant-guard operations), so
 * the header carries navigation only.
 */
@Component({
  selector: 'app-refund-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    TranslatePipe,
    MatExpansionModule,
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
  templateUrl: './refund-detail.component.html',
  styleUrl: './refund-detail.component.scss',
})
export class RefundDetailComponent {
  private readonly api = inject(RefundsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly reloadRequest = new Subject<void>();

  readonly permissions = REFUND_PERMISSIONS;

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<Refund | null>(null);

  readonly statusLabels = translatedComputed(() => refundStatusLabels(this.i18n));
  readonly destinationLabels = translatedComputed(() => refundDestinationLabels(this.i18n));

  readonly statusVariant = refundStatusVariant;

  readonly items = computed<readonly RefundItemLine[]>(() => this.record()?.items ?? []);
  /**
   * Newest first. The backend applies no ordering to the eager-load, so the
   * order is imposed here (mirrors OrderDetail's history handling).
   */
  readonly history = computed<readonly RefundStatusHistoryEntry[]>(() =>
    [...(this.record()?.status_history ?? [])].sort(
      (a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''),
    ),
  );

  readonly title = computed(() => {
    const current = this.record();
    if (!current) return '';
    return current.provider_refund_id ?? `#${current.id}`;
  });

  readonly subtitle = computed(() => {
    const current = this.record();
    if (!current) return '';
    const tenant = this.tenantLookup.nameFor(current.tenant_id);
    return tenant ?? `#${current.tenant_id}`;
  });

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
    {
      id: 'items',
      labelKey: 'refunds.detail.tabs.items',
      icon: 'ri-shopping-bag-line',
      count: this.items().length,
    },
    {
      id: 'timeline',
      labelKey: 'refunds.detail.tabs.timeline',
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
    void this.router.navigate(['/refunds']);
  }

  tenantName(record: Refund): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  destinationLabel(record: Refund): string {
    return this.destinationLabels()[record.destination] ?? String(record.destination ?? '—');
  }

  historyStatusLabel(value: number | null): string {
    if (value === null || value === undefined) {
      return this.emptyValue();
    }
    return this.statusLabels()[value] ?? String(value);
  }

  historyActorLabel(entry: RefundStatusHistoryEntry): string {
    if (!entry.changed_by) {
      return this.i18n.instant('refunds.detail.timeline.systemActor');
    }
    // The payload carries the actor's morph alias + id only — the best honest
    // label is "kind #id" (mirrors OrderDetail's actor handling).
    return `${entry.changed_by.type ?? 'actor'} #${entry.changed_by.id ?? '—'}`;
  }

  currencyName(record: Refund): string {
    return (
      record.currency?.code?.trim() ||
      (record.currency_id ? `#${record.currency_id}` : this.emptyValue())
    );
  }

  emptyValue(): string {
    return this.i18n.instant('refunds.emptyValue');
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
        // 404 is the contract (`abort(404)` in the controller). 500 also means
        // "no such refund" on this guard today; both render the not-found
        // state instead of a crash screen.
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
