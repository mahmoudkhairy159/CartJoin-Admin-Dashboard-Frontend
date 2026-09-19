import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Visual treatment of the chip — the Tagus table-badge triad, the two tones
 * Tagus's ui-kit badges add (`text-bg-warning`, `text-bg-secondary`), and
 * three lifecycle tones so a workflow enum can give every stage its own hue:
 *
 * - `success`  green   (Tagus `.delivered` / `.completed`)  — delivered, paid, approved, active
 * - `danger`   rose    (Tagus `.outOfStock` / `.pending`)   — cancelled, failed, rejected, blocked
 * - `neutral`  cobalt  (Tagus default badge)                — confirmed / closed / informational enums
 * - `warning`  amber                                        — pending, awaiting, queued
 * - `muted`    gray                                         — draft, archived, expired, dismissed
 * - `info`     sky                                          — shipped, dispatched, issued, available
 * - `progress` violet                                       — processing, picked, investigating
 * - `caution`  orange                                       — refund requested, returned, held, disputed
 *
 * Tokens: `--app{Positive,Negative,Neutral,Warning,Muted,Info,Progress,Caution}Color`
 * with a matching `…SoftColor` tint, themed for light and dark in `_tokens.scss`.
 *
 * Specificity note: styles.scss' `.mat-mdc-card … .tagus-mat-table … .badge`
 * rule (five classes) pins in-table badges to the default cobalt with
 * `.delivered`/`.outOfStock` as the only variants. The variant rules below
 * therefore bind the doubled host class plus the stable
 * `.app-status-chip__badge` class on the span itself — compiled, that is
 * six class-level selectors, which outranks the table rule at any depth
 * without !important.
 */
export type StatusChipVariant =
  'success' | 'danger' | 'neutral' | 'warning' | 'muted' | 'info' | 'progress' | 'caution';

/**
 * Renders a list/detail status as a Tagus `.badge`. The variant defaults to a
 * boolean-ish derivation (`1` → success, `0` → danger, any other enum value →
 * neutral) and can be pinned explicitly via `variant` when the value's
 * polarity differs (e.g. `blocked = 1`) or when a workflow enum needs the
 * warning/muted tones. `outline` swaps the tinted fill for a bordered chip —
 * the treatment for scope markers ("All tenants") that describe the list
 * rather than a record.
 */
@Component({
  selector: 'app-status-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': '"app-status-chip app-status-chip--" + resolvedVariant()',
    '[class.app-status-chip--outline]': 'outline()',
  },
  template: `<span
    class="badge app-status-chip__badge"
    [class.delivered]="badgeClass() === 'delivered'"
    [class.outOfStock]="badgeClass() === 'outOfStock'"
  >
    @if (icon(); as iconClass) {
      <i [class]="iconClass" aria-hidden="true"></i>
    }
    <span class="app-status-chip__label">{{ label() }}</span>
  </span>`,
  styles: `
    :host {
      display: inline-flex;
      max-width: 100%;
      vertical-align: middle;
    }

    /* Tagus table-cell badge (styles.scss .tagus-mat-table … .badge), applied
       here so the chip renders identically outside table cells. */
    /* background/color carry !important: the Tagus table stylesheet pins
       in-table badges via a nine-class selector
       (.mat-mdc-card.tagus-card … .mdc-data-table__cell .badge) that no
       component selector can outrank. The chip is the one component whose
       entire point is its color, so it wins the cascade deliberately. */
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      max-width: 100%;
      padding: 4px 13px 5px;
      border: 1px solid transparent;
      border-radius: var(--appRadiusBadge);
      background: var(--appNeutralSoftColor) !important;
      color: var(--appNeutralColor) !important;
      font-size: 14px;
      font-weight: 500;
      line-height: 1.35;
      white-space: nowrap;
    }

    .badge i {
      font-size: 14px;
      line-height: 1;
    }

    .app-status-chip__label {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    :host(.app-status-chip.app-status-chip--success) .app-status-chip__badge {
      background: var(--appPositiveSoftColor) !important;
      color: var(--appPositiveColor) !important;
    }

    :host(.app-status-chip.app-status-chip--danger) .app-status-chip__badge {
      background: var(--appNegativeSoftColor) !important;
      color: var(--appNegativeColor) !important;
    }

    :host(.app-status-chip.app-status-chip--warning) .app-status-chip__badge {
      background: var(--appWarningSoftColor) !important;
      color: var(--appWarningColor) !important;
    }

    :host(.app-status-chip.app-status-chip--muted) .app-status-chip__badge {
      background: var(--appMutedSoftColor) !important;
      color: var(--appMutedColor) !important;
    }

    :host(.app-status-chip.app-status-chip--info) .app-status-chip__badge {
      background: var(--appInfoSoftColor) !important;
      color: var(--appInfoColor) !important;
    }

    :host(.app-status-chip.app-status-chip--progress) .app-status-chip__badge {
      background: var(--appProgressSoftColor) !important;
      color: var(--appProgressColor) !important;
    }

    :host(.app-status-chip.app-status-chip--caution) .app-status-chip__badge {
      background: var(--appCautionSoftColor) !important;
      color: var(--appCautionColor) !important;
    }

    :host(.app-status-chip--outline) .badge {
      background: transparent !important;
      border-color: currentColor;
    }
  `,
})
export class StatusChipComponent {
  readonly value = input.required<string | number>();
  readonly labelMap = input<Readonly<Record<string | number, string>>>({});
  readonly variant = input<StatusChipVariant | null>(null);
  /** Optional Remix Icon class rendered before the label. */
  readonly icon = input<string | null>(null);
  /** Bordered, unfilled chip for scope/meta markers rather than record states. */
  readonly outline = input(false);

  readonly resolvedVariant = computed<StatusChipVariant>(
    () => this.variant() ?? derivedVariant(this.value()),
  );

  /** Kept for existing consumers/tests that asserted the Tagus class names. */
  readonly badgeClass = computed<'delivered' | 'outOfStock' | null>(() => {
    switch (this.resolvedVariant()) {
      case 'success':
        return 'delivered';
      case 'danger':
        return 'outOfStock';
      default:
        return null;
    }
  });

  label(): string {
    return this.labelMap()[this.value()] ?? String(this.value());
  }
}

function derivedVariant(value: string | number): StatusChipVariant {
  if (value === 1) {
    return 'success';
  }
  if (value === 0) {
    return 'danger';
  }
  return 'neutral';
}
