import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ApiError } from '@core/models/api-error.model';
import { GiftCardSecurityAlerts } from '@domain/models/gift-card.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatCardComponent, StatCardTone } from '@shared/components/stat-card/stat-card.component';
import { GIFT_CARD_PERMISSIONS } from '../../gift-cards.permissions';
import { GiftCardsApiService } from '../../services/gift-cards-api.service';

/**
 * `GET /gift-card-security-alerts` — two numbers, platform-wide.
 *
 * This is **not an alert list**. There is no per-alert record on this surface,
 * no id to drill into and nothing to acknowledge or dismiss: the two values
 * *are* the alert. They are therefore rendered as KPI tiles
 * (`app-stat-card`, the Tagus `single-stats-box`) with an explicit tone, plus
 * copy telling the operator what to do next — not as a table with two rows.
 *
 * - `quarantined_cards` — `COUNT(*)` of cards with `legacy_quarantined_at` set.
 *   Any value above zero is a warning that needs a migration follow-up.
 * - `raw_code_fields_pending_cleanup` — `Schema::hasColumn('gift_cards','code')`.
 *   `true` means the legacy plaintext-code column still exists in the database
 *   schema, which is a standing exposure until the cleanup migration runs.
 *
 * Both are read-only: nothing on the admin guard can clear either flag, so this
 * screen offers no remediation action beyond a refresh.
 */
@Component({
  selector: 'app-gift-card-security-alerts',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    TranslatePipe,
    ActionButtonComponent,
    EntityCardComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    StatCardComponent,
  ],
  templateUrl: './gift-card-security-alerts.component.html',
  styleUrl: './gift-card-security-alerts.component.scss',
})
export class GiftCardSecurityAlertsComponent {
  private readonly api = inject(GiftCardsApiService);

  private readonly loadRequest = new Subject<void>();

  readonly permissions = GIFT_CARD_PERMISSIONS;

  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly alerts = signal<GiftCardSecurityAlerts | null>(null);

  /**
   * A count, not money — `Number(...)` is safe here and nowhere else on this
   * feature. A missing body reads as zero rather than as a crash.
   */
  readonly quarantinedCards = computed(() => Number(this.alerts()?.quarantined_cards ?? 0) || 0);

  readonly rawCodePending = computed(() => this.alerts()?.raw_code_fields_pending_cleanup === true);

  /** Any quarantined card is a finding; zero is the healthy steady state. */
  readonly quarantinedTone = computed<StatCardTone>(() =>
    this.quarantinedCards() > 0 ? 'danger' : 'success',
  );

  /** The legacy plaintext column still existing is a standing exposure. */
  readonly rawCodeTone = computed<StatCardTone>(() =>
    this.rawCodePending() ? 'warning' : 'success',
  );

  /** True when both signals are clean — drives the reassuring summary copy. */
  readonly isClear = computed(() => this.quarantinedCards() === 0 && !this.rawCodePending());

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

  private fetch() {
    this.status.set('loading');

    return this.api.securityAlerts().pipe(
      tap((alerts) => {
        this.alerts.set(alerts ?? null);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.errorMessage.set(error.message || 'errors.generic');
        this.alerts.set(null);
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
