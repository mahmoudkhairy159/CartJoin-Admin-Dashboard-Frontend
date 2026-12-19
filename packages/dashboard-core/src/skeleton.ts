import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  numberAttribute,
} from '@angular/core';

export type SkeletonKind = 'text' | 'avatar' | 'card' | 'table-row' | 'chart' | 'form';

@Component({
  selector: 'cj-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.role]': 'label() ? "status" : null',
    '[attr.aria-hidden]': 'label() ? null : "true"',
  },
  template: `
    @if (label(); as message) {
      <span class="visually-hidden">{{ message }}</span>
    }
    <div class="shapes" aria-hidden="true">
      @for (_ of rows(); track $index) {
        @switch (kind()) {
          @case ('avatar') {
            <span class="surface avatar"></span>
          }
          @case ('card') {
            <div class="skeleton-card">
              <span class="surface card-title"></span>
              <span class="surface card-content"></span>
              <span class="surface short"></span>
            </div>
          }
          @case ('table-row') {
            <div class="skeleton-row" [style.--columns]="fields().length">
              @for (_ of fields(); track $index) {
                <span class="surface cell"></span>
              }
            </div>
          }
          @case ('chart') {
            <div class="skeleton-chart">
              <span class="surface card-title"></span>
              <div class="chart-bars">
                @for (height of barHeights; track $index) {
                  <span class="surface skeleton-bar" [style.block-size.%]="height"></span>
                }
              </div>
            </div>
          }
          @case ('form') {
            <div class="skeleton-fields" [style.--columns]="fields().length">
              @for (_ of fields(); track $index) {
                <div class="field">
                  <span class="surface field-label"></span>
                  <span class="surface control"></span>
                </div>
              }
            </div>
          }
          @default {
            <span class="surface line"></span>
          }
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      --surface: var(--cj-skeleton-base, var(--appMutedSurfaceColor, #e8eaed));
      --highlight: var(--cj-skeleton-highlight, var(--appBorderColor, #f1f3f5));
    }
    .visually-hidden {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      padding: 0;
      margin: -1px;
      clip-path: inset(50%);
      overflow: hidden;
      white-space: nowrap;
    }
    .shapes {
      display: grid;
      gap: 0.625rem;
    }
    .surface {
      display: block;
      min-inline-size: 0;
      border-radius: var(--cj-radius-sm, 0.375rem);
      background-color: var(--surface);
      background-image: linear-gradient(90deg, var(--surface), var(--highlight), var(--surface));
      background-size: 200% 100%;
      animation: shimmer 1.6s ease-in-out infinite;
    }
    .line,
    .cell,
    .short {
      block-size: 0.875rem;
    }
    .short {
      inline-size: 52%;
    }
    .avatar {
      inline-size: var(--cj-skeleton-avatar-size, 2.5rem);
      block-size: var(--cj-skeleton-avatar-size, 2.5rem);
      border-radius: 50%;
    }
    .skeleton-card,
    .skeleton-chart {
      display: grid;
      gap: 0.875rem;
      padding: var(--cj-skeleton-card-padding, 1rem);
      border: 1px solid var(--surface);
      border-radius: var(--cj-radius-md, 0.625rem);
    }
    .card-title {
      inline-size: min(12rem, 64%);
      block-size: 1.125rem;
    }
    .card-content {
      block-size: var(--cj-skeleton-card-size, 5rem);
      aspect-ratio: var(--cj-skeleton-card-media-ratio, auto);
      order: var(--cj-skeleton-card-media-order, 0);
    }
    .skeleton-row,
    .skeleton-fields {
      display: grid;
      grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
      gap: var(--cj-skeleton-column-gap, 1rem);
    }
    .skeleton-row {
      min-block-size: var(--cj-skeleton-row-size, 2.875rem);
      align-items: center;
      padding-inline: var(--cj-skeleton-row-padding, 0.875rem);
      border-block-end: 1px solid var(--surface);
    }
    .cell:nth-child(3n + 2) {
      inline-size: 64%;
    }
    .cell:nth-child(3n + 3) {
      inline-size: 82%;
    }
    .chart-bars {
      display: flex;
      align-items: end;
      gap: 6%;
      block-size: var(--cj-skeleton-chart-size, 12.5rem);
    }
    .skeleton-bar {
      flex: 1 1 0;
      border-end-start-radius: 0;
      border-end-end-radius: 0;
    }
    .field {
      display: grid;
      gap: 0.5rem;
    }
    .field-label {
      inline-size: 42%;
      block-size: 0.875rem;
    }
    .control {
      block-size: var(--cj-skeleton-control-size, 2.75rem);
    }
    @media (max-width: 540px) {
      .skeleton-fields {
        grid-template-columns: minmax(0, 1fr);
      }
      .skeleton-row {
        padding-inline: 0.5rem;
        gap: 0.375rem;
      }
    }
    @keyframes shimmer {
      to {
        background-position-x: -200%;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .surface {
        animation: none;
        background-image: none;
      }
    }
  `,
})
export class SkeletonComponent {
  readonly kind = input<SkeletonKind>('text');
  readonly label = input<string | null>();
  readonly repeat = input(1, { transform: numberAttribute });
  readonly columns = input(4, { transform: numberAttribute });

  protected readonly rows = computed(() => slots(this.repeat(), 25));
  protected readonly fields = computed(() => slots(this.columns(), 20));
  protected readonly barHeights = [23, 56, 43, 69, 57, 82, 73];
}

function slots(count: number, maximum: number): undefined[] {
  const length = Number.isFinite(count) ? Math.max(1, Math.min(maximum, Math.trunc(count))) : 1;
  return Array.from({ length });
}
