import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { ActorReferenceComponent } from '@shared/components/actor-reference/actor-reference.component';
import {
  StatusChipComponent,
  StatusChipVariant,
} from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';

/**
 * One status-history row, already mapped by the host detail page: what the
 * status became, when it happened and (when the payload carries it) who made
 * it happen. Features map their own `status_history` shapes onto this in
 * TypeScript — the timeline owns only the presentation.
 */
export interface StatusTimelineEntry {
  /** Translated status label — usually an enum's `label()`/lang-key value. */
  label: string;
  /** Backend UTC instant; rendered through the shared local-date-time pipe. */
  at?: string | null;
  actor?: { id: number; name?: string | null; type?: string | null } | null;
  /** Chip tone; defaults to the status-chip's neutral derivation. */
  variant?: StatusChipVariant | null;
  /** Free-form remark the actor left with the transition (e.g. a reason). */
  note?: string | null;
}

/**
 * Vertical activity/status history for detail pages: a colored node per
 * transition along a quiet connector line, the status as the shared chip
 * treatment, the timestamp and actor muted beneath. All styling is
 * token-based and flips with RTL because it uses logical properties only.
 */
@Component({
  selector: 'app-status-timeline',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActorReferenceComponent, StatusChipComponent, LocalDateTimePipe],
  template: `
    @if (entries().length === 0) {
      @if (emptyLabel(); as label) {
        <p class="app-status-timeline__empty">{{ label }}</p>
      }
    } @else {
      <ol class="app-status-timeline">
        @for (entry of entries(); track $index) {
          <li
            class="app-status-timeline__item"
            [class]="'app-status-timeline__item--' + (entry.variant ?? 'neutral')"
          >
            <span class="app-status-timeline__node" aria-hidden="true"></span>
            <div class="app-status-timeline__body">
              <app-status-chip [value]="entry.label" [variant]="entry.variant ?? null" />
              @if (entry.at) {
                <time class="app-status-timeline__at">{{ entry.at | localDateTime }}</time>
              }
              @if (entry.actor) {
                <span class="app-status-timeline__actor">
                  <app-actor-reference [actor]="entry.actor" />
                </span>
              }
              @if (entry.note; as note) {
                <p class="app-status-timeline__note">{{ note }}</p>
              }
            </div>
          </li>
        }
      </ol>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .app-status-timeline {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    /* Logical properties only: the connector sits on the inline start and
       flips with the document direction under RTL. */
    .app-status-timeline__item {
      position: relative;
      padding-inline-start: 18px;
      padding-block-end: 14px;
    }

    .app-status-timeline__item:last-child {
      padding-block-end: 0;
    }

    .app-status-timeline__item::before {
      content: '';
      position: absolute;
      inset-inline-start: 3px;
      inset-block-start: 12px;
      inset-block-end: -2px;
      width: 2px;
      background: var(--appBorderColor);
    }

    .app-status-timeline__item:last-child::before {
      display: none;
    }

    .app-status-timeline__node {
      position: absolute;
      inset-inline-start: 0;
      inset-block-start: 8px;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--appNeutralColor);
    }

    .app-status-timeline__item--success .app-status-timeline__node {
      background: var(--appPositiveColor);
    }

    .app-status-timeline__item--danger .app-status-timeline__node {
      background: var(--appNegativeColor);
    }

    .app-status-timeline__item--warning .app-status-timeline__node {
      background: var(--appWarningColor);
    }

    .app-status-timeline__item--muted .app-status-timeline__node {
      background: var(--appMutedColor);
    }

    .app-status-timeline__item--info .app-status-timeline__node {
      background: var(--appInfoColor);
    }

    .app-status-timeline__item--progress .app-status-timeline__node {
      background: var(--appProgressColor);
    }

    .app-status-timeline__item--caution .app-status-timeline__node {
      background: var(--appCautionColor);
    }

    .app-status-timeline__body {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
    }

    .app-status-timeline__at,
    .app-status-timeline__actor {
      color: var(--appMutedTextColor);
      font-size: var(--cj-text-sm);
    }

    .app-status-timeline__note {
      margin: 2px 0 0;
      color: var(--appTextColor);
      font-size: var(--cj-text-sm);
      line-height: 1.6;
      overflow-wrap: anywhere;
    }

    .app-status-timeline__empty {
      margin: 0;
      color: var(--appMutedTextColor);
      font-size: var(--cj-text-sm);
    }
  `,
})
export class StatusTimelineComponent {
  readonly entries = input<readonly StatusTimelineEntry[]>([]);
  /** Translated "no history yet" line; nothing renders without it. */
  readonly emptyLabel = input<string | null>(null);
}
