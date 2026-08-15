import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-error-state',
  standalone: true,
  imports: [MatButtonModule],
  template: `
    <section class="error-state">
      <i class="ri-error-warning-line" aria-hidden="true"></i>
      <h2>{{ title() }}</h2>
      <p>{{ message() }}</p>
      @if (retryLabel()) {
        <button mat-stroked-button type="button" (click)="retry.emit()">{{ retryLabel() }}</button>
      }
    </section>
  `,
  styles: `
    .error-state {
      display: grid;
      justify-items: center;
      gap: var(--app-space-3);
      padding: var(--app-space-8);
      text-align: center;
      color: var(--app-color-danger);
    }
  `,
})
export class ErrorStateComponent {
  readonly title = input('Unable to load');
  readonly message = input.required<string>();
  readonly retryLabel = input<string | null>('Try again');
  readonly retry = output<void>();
}
