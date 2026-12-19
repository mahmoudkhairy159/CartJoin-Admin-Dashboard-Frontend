import { chipTone } from './enum-chip-colors';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Legacy variants remain an override for flags without a generated enum. */
export type StatusChipVariant =
  'success' | 'danger' | 'neutral' | 'warning' | 'muted' | 'info' | 'progress' | 'caution';

/** One categorical chip recipe, with stable enum colors supplied by translated label maps. */
@Component({
  selector: 'app-status-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.app-status-chip--outline]': 'outline()',
    '[class]':
      '"app-status-chip app-status-chip--" + resolvedVariant() + " app-status-chip--tone-" + tone()',
    '[style.--chip-color]': "'var(--chip-' + tone() + ')'",
    '[style.--chip-fill]': "'var(--chip-' + tone() + '-soft)'",
  },
  template: `<span
    class="badge app-status-chip__badge"
    [class.delivered]="badgeClass() === 'delivered'"
    [class.outOfStock]="badgeClass() === 'outOfStock'"
  >
    @if (icon(); as iconClass) {
      <i [class]="iconClass" aria-hidden="true"></i>
    }
    <bdi class="app-status-chip__label" dir="auto">{{ label() }}</bdi>
  </span>`,
  styles: `
    :host {
      --chip-success: var(--cj-success);
      --chip-success-soft: var(--cj-success-soft);
      --chip-warning: var(--cj-warning);
      --chip-warning-soft: var(--cj-warning-soft);
      --chip-danger: var(--cj-danger);
      --chip-danger-soft: var(--cj-danger-soft);
      --chip-info: var(--cj-info);
      --chip-info-soft: var(--cj-info-soft);
      --chip-neutral: var(--cj-text);
      --chip-neutral-soft: var(--cj-sunken);
      display: inline-flex;
      max-width: 100%;
      vertical-align: middle;
      min-inline-size: 0;
    }

    /* Soft fill + strong text + dot (DESIGN.md §6). background/color keep
       !important: the Tagus table stylesheet pins in-table badges via a
       nine-class selector that no component selector can outrank. */
    .badge {
      display: inline-flex;
      align-items: center;
      gap: var(--cj-space-2);
      max-width: 100%;
      min-block-size: 24px;
      padding: 0 10px;
      border: 1px solid transparent;
      border-radius: var(--cj-radius-full);
      background: var(--chip-fill) !important;
      color: var(--chip-color) !important;
      font-family: var(--cj-font-sans);
      font-size: var(--cj-text-xs);
      font-weight: var(--cj-weight-medium);
      line-height: 1.35;
      white-space: nowrap;
    }

    .badge::before {
      content: '';
      inline-size: 6px;
      block-size: 6px;
      flex: none;
      border-radius: 50%;
      background: currentColor;
    }
    .badge:has(i)::before {
      display: none;
    }
    .badge i {
      font-size: var(--cj-text-xs);
      line-height: 1;
    }

    .app-status-chip__label {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    @media (max-width: 767px) {
      .app-status-chip__label {
        overflow-wrap: anywhere;
        white-space: normal;
      }
    }

    :host(.app-status-chip--outline) .badge {
      background: transparent !important;
      border-color: var(--cj-border);
    }
  `,
})
export class StatusChipComponent {
  readonly value = input.required<string | number>();
  readonly labelMap = input<Readonly<Record<string | number, string>>>({});
  /** Preserve resource-provided labels and unknown-value fallbacks without changing enum identity. */
  readonly displayLabel = input<string | null>(null);
  readonly variant = input<StatusChipVariant | null>(null);
  /** Optional Remix Icon class rendered before the label. */
  readonly icon = input<string | null>(null);
  /** Bordered, unfilled chip for scope/meta markers rather than record states. */
  readonly outline = input(false);

  readonly tone = computed(() => chipTone(this.value(), this.labelMap(), this.variant()));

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
    return this.displayLabel() ?? this.labelMap()[this.value()] ?? String(this.value());
  }
}

function derivedVariant(value: string | number): StatusChipVariant {
  if (value === 1) {
    return 'success';
  }
  if (value === 0) {
    return 'muted';
  }
  return 'neutral';
}
