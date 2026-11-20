import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

export type AlertTone = 'danger' | 'success' | 'warning' | 'info';

/**
 * Tagus `ui-kit/alerts` port for in-page feedback: the form-level 422/5xx
 * summary above a form, a standing notice on a record ("reversal is tenant-side
 * only"), an outcome-unknown warning after an ambiguous write, or a success
 * confirmation that stays on screen. Toasts remain the transport for
 * transient feedback; this component is for messages the operator needs to
 * keep reading.
 *
 * A raised neutral surface with a hairline border. Tone picks only the icon
 * color and the live-region
 * role: `alert` (assertive) for danger, `status` (polite) otherwise. A danger
 * alert takes focus when it appears, because it substitutes for the field the
 * operator just submitted from.
 */
@Component({
  selector: 'app-alert',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: {
    class: 'app-alert-host',
  },
  template: `
    <div
      class="app-alert"
      [class]="'app-alert app-alert--' + tone()"
      [attr.role]="role()"
      [attr.tabindex]="focusOnShow() ? -1 : null"
      #banner
    >
      <i
        class="app-alert__icon"
        [class]="'app-alert__icon ' + resolvedIcon()"
        aria-hidden="true"
      ></i>
      <div class="app-alert__body">
        @if (title(); as heading) {
          <strong class="app-alert__title">{{ heading }}</strong>
        }
        <div class="app-alert__message"><ng-content /></div>
      </div>
      @if (dismissible()) {
        <button
          type="button"
          class="app-alert__close"
          [attr.aria-label]="'dialog.close' | translate"
          (click)="dismissed.emit()"
        >
          <i class="ri-close-line" aria-hidden="true"></i>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .app-alert {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      margin-block-end: 20px;
      padding: 12px 16px;
      border-radius: var(--appRadiusCard);
      border: 1px solid var(--appBorderColor);
      background: var(--appRaisedSurfaceColor);
      color: var(--appTextColor);
      font-size: var(--cj-text-md);
      line-height: 1.55;
    }

    .app-alert:focus-visible {
      outline: 2px solid var(--heraBlueColor);
      outline-offset: 2px;
    }

    .app-alert__icon {
      flex-shrink: 0;
      font-size: var(--cj-text-base);
      line-height: 1.35;
    }

    .app-alert__body {
      flex: 1 1 auto;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .app-alert__title {
      display: block;
      margin-block-end: 2px;
      font-weight: 500;
    }

    .app-alert__message :is(p, ul, ol):last-child {
      margin-block-end: 0;
    }

    .app-alert__close {
      display: inline-grid;
      place-items: center;
      flex-shrink: 0;
      width: 44px;
      height: 44px;
      margin-block: -3px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      font-size: var(--cj-text-base);
      cursor: pointer;
      transition: background-color var(--app-motion-duration) var(--app-motion-ease);
    }

    .app-alert__close:hover,
    .app-alert__close:focus-visible {
      background-color: color-mix(in srgb, var(--appShadowBaseColor) 6%, transparent);
    }

    .app-alert--danger .app-alert__icon {
      color: var(--appNegativeColor);
    }
    .app-alert--success .app-alert__icon {
      color: var(--appPositiveColor);
    }
    .app-alert--warning .app-alert__icon {
      color: var(--appWarningColor);
    }
    .app-alert--info .app-alert__icon {
      color: var(--appInfoColor);
    }
  `,
})
export class AlertComponent {
  readonly tone = input<AlertTone>('danger');
  /** Optional bold first line. */
  readonly title = input<string | null>(null);
  /** Remix Icon class; defaults per tone. */
  readonly icon = input<string | null>(null);
  readonly dismissible = input(false);
  /** Move focus to the banner when it renders; defaults to danger only. */
  readonly autofocus = input<boolean | null>(null);
  readonly dismissed = output<void>();

  private readonly banner = viewChild<ElementRef<HTMLElement>>('banner');

  readonly role = computed(() => (this.tone() === 'danger' ? 'alert' : 'status'));
  readonly focusOnShow = computed(() => this.autofocus() ?? this.tone() === 'danger');
  readonly resolvedIcon = computed(() => {
    const explicit = this.icon();
    if (explicit) {
      return explicit;
    }
    switch (this.tone()) {
      case 'success':
        return 'ri-checkbox-circle-line';
      case 'warning':
        return 'ri-alarm-warning-line';
      case 'info':
        return 'ri-information-line';
      default:
        return 'ri-error-warning-line';
    }
  });

  constructor() {
    effect(() => {
      if (!this.focusOnShow()) {
        return;
      }
      const banner = this.banner();
      if (banner !== undefined) {
        queueMicrotask(() => banner.nativeElement.focus({ preventScroll: false }));
      }
    });
  }
}
