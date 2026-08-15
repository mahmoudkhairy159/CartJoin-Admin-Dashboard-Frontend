import { Component, input } from '@angular/core';

@Component({
  selector: 'app-skeleton',
  standalone: true,
  template: `
    <div class="skeleton" [class.skeleton--circle]="shape() === 'circle'">
      @for (_ of rows(); track $index) {
        <span></span>
      }
    </div>
  `,
  styles: `
    .skeleton {
      display: grid;
      gap: var(--app-space-3);
    }

    span {
      display: block;
      height: 1rem;
      border-radius: var(--app-radius-sm);
      background: linear-gradient(
        90deg,
        var(--app-color-surface-muted),
        var(--app-color-border),
        var(--app-color-surface-muted)
      );
      background-size: 200% 100%;
      animation: app-skeleton 1.4s ease-in-out infinite;
    }

    .skeleton--circle span {
      width: 3rem;
      height: 3rem;
      border-radius: 999px;
    }

    @keyframes app-skeleton {
      to {
        background-position-x: -200%;
      }
    }
  `,
})
export class SkeletonComponent {
  readonly repeat = input(3);
  readonly shape = input<'line' | 'circle'>('line');

  rows(): readonly number[] {
    return Array.from({ length: this.repeat() }, (_, index) => index);
  }
}
