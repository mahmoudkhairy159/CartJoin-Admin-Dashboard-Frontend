import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [MatButtonModule],
  template: `
    <section class="empty-state">
      <i [class]="icon()" aria-hidden="true"></i>
      <h2>{{ title() }}</h2>
      <p>{{ description() }}</p>
      @if (actionLabel()) {
        <button mat-flat-button type="button" (click)="action.emit()">{{ actionLabel() }}</button>
      }
    </section>
  `,
  styles: `
    .empty-state {
      display: grid;
      justify-items: center;
      gap: var(--app-space-3);
      padding: var(--app-space-8);
      text-align: center;
    }

    i {
      font-size: 2rem;
      color: var(--app-color-muted);
    }
  `,
})
export class EmptyStateComponent {
  readonly icon = input('ri-inbox-line');
  readonly title = input.required<string>();
  readonly description = input('');
  readonly actionLabel = input<string | null>(null);
  readonly action = output<void>();
}
