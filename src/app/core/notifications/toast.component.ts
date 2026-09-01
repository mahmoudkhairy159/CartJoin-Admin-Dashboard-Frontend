import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MAT_SNACK_BAR_DATA, MatSnackBarRef } from '@angular/material/snack-bar';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastData {
  readonly action: string;
  readonly kind: ToastKind;
  readonly message: string;
}

const TOAST_ICONS: Readonly<Record<ToastKind, string>> = {
  success: 'ri-check-line',
  error: 'ri-error-warning-line',
  info: 'ri-information-line',
};

@Component({
  selector: 'app-toast',
  standalone: true,
  template: `
    <div class="app-toast-card {{ kindClass() }}" role="status">
      <span class="app-toast-card__glow" aria-hidden="true"></span>
      <span class="app-toast-card__icon" aria-hidden="true">
        <i [class]="iconClass()"></i>
      </span>
      <span class="app-toast-card__message">{{ data.message }}</span>
      <button type="button" class="app-toast-card__action" (click)="dismiss()">
        {{ data.action }}
      </button>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .app-toast-card {
        position: relative;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        gap: 12px;
        align-items: center;
        min-width: min(420px, calc(100vw - 32px));
        max-width: min(620px, calc(100vw - 32px));
        padding: 14px 16px;
        overflow: hidden;
        color: #f8f9ff;
        background:
          radial-gradient(circle at 10% 0%, color-mix(in srgb, var(--toast-accent) 28%, transparent), transparent 34%),
          linear-gradient(135deg, rgba(255, 255, 255, 0.11), transparent 48%),
          #2f3138;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        box-shadow:
          0 24px 60px rgba(15, 23, 42, 0.26),
          0 10px 22px rgba(15, 23, 42, 0.18);
      }

      .app-toast-card--success {
        --toast-accent: var(--aareRiverColor, #00b69b);
      }

      .app-toast-card--error {
        --toast-accent: #ee368c;
      }

      .app-toast-card--info {
        --toast-accent: var(--heraBlueColor, #757fef);
      }

      .app-toast-card__glow {
        position: absolute;
        inset-block: 10px;
        inset-inline-start: 0;
        width: 4px;
        border-radius: 0 999px 999px 0;
        background: var(--toast-accent);
        box-shadow: 0 0 20px color-mix(in srgb, var(--toast-accent) 65%, transparent);
      }

      .app-toast-card__icon {
        position: relative;
        display: inline-grid;
        place-items: center;
        width: 34px;
        height: 34px;
        color: var(--toast-accent);
        background: color-mix(in srgb, var(--toast-accent) 18%, transparent);
        border: 1px solid color-mix(in srgb, var(--toast-accent) 34%, transparent);
        border-radius: 10px;
        font-size: 19px;
        line-height: 1;
      }

      .app-toast-card__message {
        min-width: 0;
        font-size: 14px;
        font-weight: 700;
        line-height: 1.45;
        letter-spacing: 0.01em;
        overflow-wrap: anywhere;
      }

      .app-toast-card__action {
        position: relative;
        min-height: 34px;
        padding: 0 10px;
        color: #c8d0ff;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(200, 208, 255, 0.16);
        border-radius: 8px;
        font: inherit;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        transition:
          background-color 0.18s ease,
          color 0.18s ease,
          border-color 0.18s ease,
          transform 0.18s ease;
      }

      .app-toast-card__action:hover {
        color: #ffffff;
        background: color-mix(in srgb, var(--toast-accent) 22%, rgba(255, 255, 255, 0.08));
        border-color: color-mix(in srgb, var(--toast-accent) 38%, rgba(255, 255, 255, 0.16));
        transform: translateY(-1px);
      }

      .app-toast-card__action:focus-visible {
        outline: 2px solid color-mix(in srgb, var(--toast-accent) 74%, white);
        outline-offset: 2px;
      }

      :host-context([dir='rtl']) .app-toast-card__glow,
      :host-context(body.rtl-enabled) .app-toast-card__glow {
        inset-inline-start: auto;
        inset-inline-end: 0;
        border-radius: 999px 0 0 999px;
      }

      :host-context(body.dark-theme) .app-toast-card {
        background:
          radial-gradient(circle at 10% 0%, color-mix(in srgb, var(--toast-accent) 22%, transparent), transparent 34%),
          linear-gradient(135deg, rgba(255, 255, 255, 0.08), transparent 48%),
          #1f232c;
        border-color: rgba(255, 255, 255, 0.11);
        box-shadow:
          0 24px 60px rgba(0, 0, 0, 0.48),
          0 10px 22px rgba(0, 0, 0, 0.32);
      }

      @media (max-width: 575px) {
        .app-toast-card {
          grid-template-columns: auto minmax(0, 1fr);
          min-width: calc(100vw - 24px);
          padding: 13px 14px;
        }

        .app-toast-card__action {
          grid-column: 2;
          justify-self: start;
          margin-top: -4px;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastComponent {
  protected readonly data = inject<ToastData>(MAT_SNACK_BAR_DATA);
  private readonly snackBarRef = inject(MatSnackBarRef<ToastComponent>);

  protected readonly iconClass = computed(() => TOAST_ICONS[this.data.kind]);
  protected readonly kindClass = computed(() => `app-toast-card--${this.data.kind}`);

  dismiss(): void {
    this.snackBarRef.dismiss();
  }
}
