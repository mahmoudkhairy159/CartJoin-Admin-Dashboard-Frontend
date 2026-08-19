import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Visual treatment of the chip; Tagus badge variants. */
export type StatusChipVariant = 'success' | 'danger' | 'neutral';

/**
 * Renders a list/detail status as a Tagus `.badge`:
 * `.delivered` (green) for success, `.outOfStock` (pink) for danger/inactive,
 * and the default hera-blue badge for everything else.
 *
 * The variant defaults to a boolean-ish derivation (`1` → success, `0` →
 * danger, any other enum value → neutral) and can be pinned explicitly via
 * the `variant` input when the value's polarity differs (e.g. `blocked = 1`).
 */
@Component({
  selector: 'app-status-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge" [class.delivered]="badgeClass() === 'delivered'" [class.outOfStock]="badgeClass() === 'outOfStock'">{{
    label()
  }}</span>`,
  styles: `
    /* Tagus table-cell badge (styles.scss .tagus-mat-table … .badge), applied
       here so the chip renders identically outside table cells. */
    .badge {
      font-size: 14px;
      border-radius: 4px;
      padding: 4px 13px 5px;
      color: var(--heraBlueColor);
      background: rgba(117, 127, 239, 0.1);

      &.delivered {
        background: rgba(0, 182, 155, 0.1);
        color: #00b69b;
      }

      &.outOfStock {
        color: #ee368c;
        background: rgba(238, 54, 140, 0.1);
      }
    }
  `,
})
export class StatusChipComponent {
  readonly value = input.required<string | number>();
  readonly labelMap = input<Readonly<Record<string | number, string>>>({});
  readonly variant = input<StatusChipVariant | null>(null);

  readonly badgeClass = computed<'delivered' | 'outOfStock' | null>(() => {
    switch (this.variant() ?? derivedVariant(this.value())) {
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
