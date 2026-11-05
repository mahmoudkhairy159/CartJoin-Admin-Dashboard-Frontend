import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MAT_SNACK_BAR_DATA } from '@angular/material/snack-bar';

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

@Component({
  selector: 'app-toast',
  standalone: true,
  template: `
    <div class="app-toast-card {{ kindClass() }}" role="status">
      <span class="app-toast-card__icon" aria-hidden="true">
        <i [class]="iconClass()"></i>
      </span>
      <span class="app-toast-card__message">{{ data.message }}</span>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .app-toast-card {
        --toast-accent: var(--heraBlueColor, var(--appLinkColor));
        --toast-accent-soft: color-mix(in srgb, var(--appAccentFillColor) 11%, transparent);
        --toast-border: color-mix(in srgb, var(--appAccentFillColor) 20%, transparent);

        position: relative;
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        gap: 12px;
        align-items: center;
        min-width: min(360px, calc(100vw - 32px));
        max-width: min(520px, calc(100vw - 32px));
        padding: 13px 16px;
        color: var(--blackColor, var(--appHeadingColor));
        background:
          linear-gradient(135deg, var(--appNeutralSoftColor), transparent 42%),
          var(--whiteColor, var(--appSurfaceColor));
        border: 1px solid var(--toast-border);
        border-inline-start: 4px solid var(--toast-accent);
        border-radius: 10px;
        box-shadow:
          0 14px 34px color-mix(in srgb, var(--appAccentFillColor) 18%, transparent),
          0 6px 18px color-mix(in srgb, var(--appShadowBaseColor) 8%, transparent);
      }

      .app-toast-card--success {
        --toast-accent: var(--aareRiverColor, var(--appPositiveColor));
        --toast-accent-soft: var(--appPositiveSoftColor);
        --toast-border: color-mix(in srgb, var(--appPositiveColor) 24%, transparent);
      }

      .app-toast-card--error {
        --toast-accent: var(--appNegativeColor);
        --toast-accent-soft: var(--appNegativeSoftColor);
        --toast-border: color-mix(in srgb, var(--appNegativeColor) 22%, transparent);
      }

      .app-toast-card--info {
        --toast-accent: var(--heraBlueColor, var(--appLinkColor));
        --toast-accent-soft: color-mix(in srgb, var(--appAccentFillColor) 11%, transparent);
        --toast-border: color-mix(in srgb, var(--appAccentFillColor) 22%, transparent);
      }

      .app-toast-card::after {
        content: '';
        position: absolute;
        inset-inline: 0;
        inset-block-end: 0;
        height: 3px;
        background: linear-gradient(
          90deg,
          var(--toast-accent),
          color-mix(in srgb, var(--toast-accent) 28%, transparent)
        );
        transform-origin: left center;
        animation: app-toast-progress 5s linear forwards;
      }

      .app-toast-card__icon {
        display: inline-grid;
        place-items: center;
        width: 32px;
        height: 32px;
        color: var(--toast-accent);
        background: var(--toast-accent-soft);
        border-radius: 9px;
        font-size: 18px;
        line-height: 1;
      }

      .app-toast-card__message {
        min-width: 0;
        color: var(--blackColor, var(--appHeadingColor));
        font-size: 14px;
        font-weight: 700;
        line-height: 1.45;
        overflow-wrap: anywhere;
      }

      :host-context([dir='rtl']) .app-toast-card,
      :host-context(body.rtl-enabled) .app-toast-card {
        border-inline-start: 1px solid var(--toast-border);
        border-inline-end: 4px solid var(--toast-accent);
      }

      :host-context(body.dark-theme) .app-toast-card {
        color: var(--whiteColor, var(--appSurfaceColor));
        background:
          linear-gradient(
            135deg,
            color-mix(in srgb, var(--toast-accent) 16%, transparent),
            transparent 42%
          ),
          var(--appElevatedSurfaceColor);
        border-color: color-mix(in srgb, var(--toast-accent) 30%, var(--appBorderColor));
        box-shadow:
          0 16px 40px color-mix(in srgb, var(--appShadowBaseColor) 38%, transparent),
          0 6px 18px color-mix(in srgb, var(--appShadowBaseColor) 22%, transparent);
      }

      :host-context(body.dark-theme) .app-toast-card__message {
        color: var(--whiteColor, var(--appSurfaceColor));
      }

      @keyframes app-toast-progress {
        from {
          transform: scaleX(1);
        }
        to {
          transform: scaleX(0);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .app-toast-card::after {
          animation: none;
        }
      }

      @media (max-width: 575px) {
        .app-toast-card {
          min-width: calc(100vw - 24px);
          padding: 12px 14px;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastComponent {
  protected readonly data = inject<ToastData>(MAT_SNACK_BAR_DATA);

  protected readonly iconClass = computed(() => TOAST_ICONS[this.data.kind]);
  protected readonly kindClass = computed(() => `app-toast-card--${this.data.kind}`);
}
