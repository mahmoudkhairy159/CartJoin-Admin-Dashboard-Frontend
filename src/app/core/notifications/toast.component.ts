import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MAT_SNACK_BAR_DATA, MatSnackBarRef } from '@angular/material/snack-bar';
import { TranslatePipe } from '@ngx-translate/core';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastData {
  readonly kind: ToastKind;
  readonly message: string;
}

const TOAST_ICONS: Readonly<Record<ToastKind, string>> = {
  success: 'ri-check-line',
  error: 'ri-error-warning-line',
  info: 'ri-information-line',
};

/**
 * Errors are `role="alert"` and stay until dismissed (DESIGN.md §6); success and
 * info toasts are polite and time out (see ToastPresenter).
 */
@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <div class="app-toast-card {{ kindClass() }}" [attr.role]="isError ? 'alert' : 'status'">
      <span class="app-toast-card__icon" aria-hidden="true">
        <i [class]="iconClass()"></i>
      </span>
      <span class="app-toast-card__message">{{ data.message }}</span>
      <button
        type="button"
        class="app-toast-card__close"
        [attr.aria-label]="'actions.dismiss' | translate"
        (click)="dismiss()"
      >
        <i class="ri-close-line" aria-hidden="true"></i>
      </button>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .app-toast-card {
        --toast-accent: var(--cj-info);

        position: relative;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        gap: var(--cj-space-3);
        align-items: center;
        min-width: min(360px, calc(100vw - 32px));
        max-width: min(520px, calc(100vw - 32px));
        padding: var(--cj-space-2);
        padding-inline: var(--cj-space-4) var(--cj-space-2);
        color: var(--cj-text);
        background: var(--cj-elevated);
        border: 1px solid var(--cj-border);
        border-inline-start: 3px solid var(--toast-accent);
        border-radius: var(--cj-radius-md);
        box-shadow: var(--cj-elevation-2), var(--cj-inset-highlight);
      }

      .app-toast-card--success {
        --toast-accent: var(--cj-success);
      }

      .app-toast-card--error {
        --toast-accent: var(--cj-danger);
      }

      .app-toast-card__icon {
        display: inline-grid;
        place-items: center;
        color: var(--toast-accent);
        font-size: var(--cj-text-xl);
        line-height: 1;
      }

      .app-toast-card__message {
        min-width: 0;
        color: var(--cj-ink);
        font-size: var(--cj-text-md);
        line-height: var(--cj-leading-normal);
        overflow-wrap: anywhere;
      }

      .app-toast-card__close {
        display: inline-grid;
        place-items: center;
        inline-size: var(--cj-size-touch);
        block-size: var(--cj-size-touch);
        padding: 0;
        border: 0;
        border-radius: var(--cj-radius-sm);
        background: transparent;
        color: var(--cj-muted);
        font-size: var(--cj-text-lg);
        cursor: pointer;
        transition:
          background-color var(--cj-duration-fast) var(--cj-ease-out),
          color var(--cj-duration-fast) var(--cj-ease-out);
      }

      .app-toast-card__close:hover {
        background: var(--cj-sunken);
        color: var(--cj-ink);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastComponent {
  protected readonly data = inject<ToastData>(MAT_SNACK_BAR_DATA);
  private readonly ref = inject(MatSnackBarRef, { optional: true });

  protected readonly isError = this.data.kind === 'error';
  protected readonly iconClass = computed(() => TOAST_ICONS[this.data.kind]);
  protected readonly kindClass = computed(() => `app-toast-card--${this.data.kind}`);

  protected dismiss(): void {
    this.ref?.dismiss();
  }
}
