import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

/**
 * Shared Tagus blank-page composition used by empty / error / not-found
 * placeholders (icon + title + muted copy + optional CTA).
 */
@Component({
  selector: 'app-inline-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule],
  template: `
    <section class="app-inline-state" [attr.aria-labelledby]="titleId">
      <i
        [class]="icon()"
        [class.app-inline-state__icon--danger]="tone() === 'danger'"
        aria-hidden="true"
      ></i>
      <div class="app-inline-state__copy" [attr.role]="tone() === 'danger' ? 'alert' : 'status'">
        <h2 class="app-inline-state__title" [id]="titleId">{{ title() }}</h2>
        @if (message()) {
          <p dir="auto">{{ message() }}</p>
        }
      </div>
      @if (actionLabel()) {
        <button
          mat-flat-button
          class="app-pressable action-button"
          [class]="actionClass()"
          type="button"
          (click)="action.emit()"
          [class.action-button--primary]="actionClass() !== 'gray'"
          [class.action-button--secondary]="actionClass() === 'gray'"
        >
          {{ actionLabel() }}
        </button>
      }
    </section>
  `,
  styles: `
    .app-inline-state {
      display: grid;
      justify-items: center;
      gap: var(--appSpace3);
      padding-block: var(--cj-space-10);
      padding-inline: var(--appSpace3);
      text-align: center;
    }

    .app-inline-state > i {
      display: inline-grid;
      place-items: center;
      inline-size: var(--cj-size-control-lg);
      block-size: var(--cj-size-control-lg);
      border-radius: var(--cj-radius-full);
      background: var(--appMutedSurfaceColor);
      color: var(--appMutedTextColor);
      font-size: var(--cj-text-2xl);
    }

    .app-inline-state > .app-inline-state__icon--danger {
      background: var(--cj-danger-soft);
      color: var(--appNegativeColor);
    }

    .app-inline-state__copy {
      min-inline-size: 0;
      max-inline-size: 48ch;
      overflow-wrap: anywhere;
    }

    .app-inline-state__title {
      margin: 0;
      color: var(--appHeadingColor);
      font-size: var(--appTextSectionTitle);
      font-weight: var(--cj-weight-semibold);
      line-height: var(--appLeadingHeading);
    }

    .app-inline-state p {
      margin: var(--appSpace1) 0 0;
      color: var(--appMutedTextColor);
      font-size: var(--appTextBody);
      line-height: var(--appLeadingBody);
    }
  `,
})
export class InlineStateComponent {
  private static nextId = 0;

  readonly icon = input.required<string>();
  readonly title = input.required<string>();
  readonly message = input('');
  readonly tone = input<'muted' | 'danger'>('muted');
  readonly actionLabel = input<string | null>(null);
  readonly actionClass = input('tagus');
  readonly action = output<void>();
  readonly titleId = `inline-state-title-${InlineStateComponent.nextId++}`;
}
