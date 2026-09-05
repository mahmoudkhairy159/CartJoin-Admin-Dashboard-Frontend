import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

export type StatCardTone = 'neutral' | 'success' | 'warning' | 'danger';

/**
 * Tagus `single-stats-box` KPI tile, extracted from the dashboard so the
 * flat-aggregate finance screens — commission reports, wallet overview, gift
 * card overview, loyalty overview, reconciliation summaries — render one
 * consistent card instead of four near-copies.
 *
 * `value` is projected as a **string**: every finance figure on those screens is
 * either a bcmath money string or an integer count, and neither may be routed
 * through a JS `number` (CLAUDE.md hard rule 6). The caller formats; this
 * component only presents.
 */
@Component({
  selector: 'app-stat-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule],
  template: `
    <mat-card class="single-stats-box tagus-card mb-25 app-motion-card app-stat-card">
      <div class="d-flex justify-content-space-between align-items-center">
        <div class="title">
          <span class="d-block gray-color">{{ label() }}</span>
          <h3 class="mb-0 app-stat-card__value" [class]="'app-stat-card__value--' + tone()">
            <bdi [attr.dir]="valueDir()">{{ value() }}</bdi>
          </h3>
          @if (hint()) {
            <span class="d-block gray-color app-stat-card__hint">{{ hint() }}</span>
          }
        </div>
        @if (icon()) {
          <div class="icon">
            <i [class]="icon()" aria-hidden="true"></i>
          </div>
        }
      </div>
      <ng-content />
    </mat-card>
  `,
  styles: `
    .app-stat-card__value {
      /* Money and point totals are long; never let one blow out the tile. */
      overflow-wrap: anywhere;
    }

    .app-stat-card__value--success {
      color: var(--successColor);
    }

    .app-stat-card__value--warning {
      color: var(--orangeColor, var(--dangerColor));
    }

    .app-stat-card__value--danger {
      color: var(--dangerColor);
    }

    .app-stat-card__hint {
      margin-block-start: 4px;
      font-size: 12px;
    }
  `,
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly hint = input<string | null>(null);
  readonly icon = input<string | null>(null);
  readonly tone = input<StatCardTone>('neutral');
  /**
   * Digits, signs and currency affixes read left-to-right even in Arabic, so a
   * numeric tile isolates as `ltr`; a textual one (a timestamp label, a status
   * word) stays `auto`.
   */
  readonly valueDir = input<'ltr' | 'auto'>('ltr');
}
