import {
  ChangeDetectionStrategy,
  Component,
  computed,
  booleanAttribute,
  input,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';

export type StatCardTone = 'neutral' | 'success' | 'warning' | 'danger';

/**
 * Tagus `single-stats-box` KPI tile, extracted from the dashboard so the
 * flat-aggregate finance screens — commission reports, wallet overview, gift
 * card overview, loyalty overview, reconciliation summaries — and the record
 * metrics on detail overviews render one consistent card instead of four
 * near-copies.
 *
 * `value` is projected as a **string**: every finance figure on those screens is
 * either a bcmath money string or an integer count, and neither may be routed
 * through a JS `number` (CLAUDE.md hard rule 6). The caller formats; this
 * component only presents.
 *
 * The tile is not actionable. Counts and money share one figure style: Plex Sans
 * 30/600 tabular (DESIGN.md §3). `icon` renders in a tone-tinted square and
 * `tone` colours the icon and the hint (the delta line), so a "failed payments"
 * tile reads differently from revenue.
 *
 * Set `flat` when the card is already inside another card — the dashboard
 * nests one of these per KPI tile — so it drops its own shadow and bottom
 * margin instead of rendering a frame inside a frame. Without it the host has
 * to reach in with `::ng-deep`, which is deprecated and breaks encapsulation.
 */
@Component({
  selector: 'app-stat-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule],
  template: `
    <mat-card
      class="tagus-card app-stat-card app-stat-card--tone-{{ tone() }}"
      [class.app-stat-card--flat]="flat()"
    >
      <div class="app-stat-card__head">
        <span class="app-stat-card__label">{{ label() }}</span>
        @if (icon(); as iconClass) {
          <span class="app-stat-card__icon" aria-hidden="true"><i [class]="iconClass"></i></span>
        }
      </div>
      <div class="app-stat-card__value" [class.app-stat-card__value--money]="money()">
        @if (loading()) {
          <span class="app-stat-card__placeholder" aria-hidden="true"></span>
        } @else {
          <bdi [attr.dir]="valueDir()"
            >{{ displayValue() }}
            @if (displayCurrency() && value() !== '—') {
              <span class="app-money__currency">{{ displayCurrency() }}</span>
            }
          </bdi>
        }
      </div>
      @if (hint()) {
        <span class="app-stat-card__hint"
          ><bdi dir="auto">{{ hint() }}</bdi></span
        >
      }
      <div class="app-stat-card__action"><ng-content /></div>
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      block-size: auto;
    }
    .app-stat-card {
      --stat-tone: var(--cj-muted);
      --stat-tone-soft: var(--cj-sunken);
      display: flex !important;
      flex-direction: column;
      gap: var(--cj-space-2);
      block-size: auto;
      min-block-size: 0;
      padding: var(--cj-space-5) !important;
      margin: 0;
      container-type: inline-size;
    }
    .app-stat-card--tone-success {
      --stat-tone: var(--cj-success);
      --stat-tone-soft: var(--cj-success-soft);
    }
    .app-stat-card--tone-warning {
      --stat-tone: var(--cj-warning);
      --stat-tone-soft: var(--cj-warning-soft);
    }
    .app-stat-card--tone-danger {
      --stat-tone: var(--cj-danger);
      --stat-tone-soft: var(--cj-danger-soft);
    }
    .app-stat-card__head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--cj-space-3);
      min-inline-size: 0;
    }
    .app-stat-card__label {
      color: var(--cj-muted);
      font-size: var(--cj-text-sm);
      line-height: var(--cj-leading-normal);
    }
    .app-stat-card__icon {
      display: inline-grid;
      place-items: center;
      flex: none;
      inline-size: 32px;
      block-size: 32px;
      border-radius: var(--cj-radius-sm);
      background: var(--stat-tone-soft);
      color: var(--stat-tone);
      font-size: var(--cj-text-lg);
      line-height: 1;
    }
    .app-stat-card__hint {
      color: var(--cj-muted);
      font-size: var(--cj-text-xs);
      font-weight: var(--cj-weight-medium);
      line-height: var(--cj-leading-normal);
    }
    .app-stat-card:not(.app-stat-card--tone-neutral) .app-stat-card__hint {
      color: var(--stat-tone);
    }
    .app-stat-card__value,
    .app-stat-card__value--money {
      color: var(--cj-ink);
      font-family: var(--cj-font-sans);
      /* 30px KPI figure (DESIGN.md §3) that steps down inside narrow cards
         instead of breaking a number across lines (break-ui: 98765432.10). */
      font-size: clamp(var(--cj-text-xl), 13cqi, var(--cj-text-3xl));
      font-weight: var(--cj-weight-semibold);
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
      overflow-wrap: normal;
      white-space: nowrap;
    }
    .app-stat-card__placeholder {
      display: block;
      position: relative;
      inline-size: 4ch;
      block-size: 1.2em;
    }
    .app-stat-card__placeholder::after {
      position: absolute;
      inset: 15% 0;
      border-radius: var(--cj-radius-sm);
      background: var(--cj-sunken);
      content: '';
    }
    .app-stat-card__value .app-money__currency {
      margin-inline-start: var(--cj-space-1);
      color: var(--cj-muted);
      font-size: var(--cj-text-sm);
      font-weight: var(--cj-weight-medium);
    }
    .app-stat-card__action {
      margin-block-start: 0;
      &:empty {
        display: none;
      }
    }
    .app-stat-card--flat {
      min-block-size: 0;
      box-shadow: none;
      border: 0 !important;
      margin: 0;
    }
  `,
})
export class StatCardComponent {
  readonly label = input<string>('');
  readonly value = input.required<string>();
  readonly loading = input(false);
  readonly money = input(false, { transform: booleanAttribute });
  readonly currency = input<string | null>(null);
  private readonly moneyParts = computed(() =>
    this.money() ? /^(.*?)\s+([A-Z]{3})$/.exec(this.value()) : null,
  );
  readonly displayValue = computed(() => this.moneyParts()?.[1] ?? this.value());
  readonly displayCurrency = computed(() => this.currency() ?? this.moneyParts()?.[2] ?? null);
  readonly hint = input<string | null>(null);
  readonly icon = input<string | null>(null);
  readonly tone = input<StatCardTone>('neutral');
  /**
   * Drop the card frame and the bottom margin for a tile that is already
   * inside a card (the dashboard nests one per KPI tile). Keeps the host from
   * having to `::ng-deep` into this component to undo its own chrome.
   */
  readonly flat = input(false, { transform: booleanAttribute });
  /**
   * Digits, signs and currency affixes read left-to-right even in Arabic, so a
   * numeric tile isolates as `ltr`; a textual one (a timestamp label, a status
   * word) stays `auto`.
   */
  readonly valueDir = input<'ltr' | 'auto'>('ltr');
}
