import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-not-found-state',
  standalone: true,
  imports: [MatButtonModule],
  template: `
    <section class="not-found-state">
      <i [class]="icon()" aria-hidden="true"></i>
      <h2>{{ title() }}</h2>
      <p>{{ description() }}</p>
      @if (actionLabel()) {
        <button mat-stroked-button type="button" (click)="action.emit()">
          {{ actionLabel() }}
        </button>
      }
    </section>
  `,
  styles: `
    .not-found-state {
      display: grid;
      justify-items: center;
      gap: var(--app-space-3);
      padding: var(--app-space-8);
      text-align: center;
    }

    i {
      color: var(--app-color-muted);
      font-size: 2rem;
      line-height: 1;
    }

    h2,
    p {
      margin: 0;
    }

    p {
      color: var(--app-color-muted);
    }
  `,
})
export class NotFoundStateComponent {
  readonly icon = input('ri-search-eye-line');
  readonly title = input.required<string>();
  readonly description = input('');
  readonly actionLabel = input<string | null>(null);
  readonly action = output<void>();
}
