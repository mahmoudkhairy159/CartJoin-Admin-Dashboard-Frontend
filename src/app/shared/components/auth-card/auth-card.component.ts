import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The shared chrome for every authentication screen, ported from Tagus's
 * 'authentication/*' templates: a 510px column holding a title block (heading +
 * brand mark + muted subtitle), the projected form, and a centred footer link.
 *
 * Tagus renders the brand slot with 'img/logo-icon.png'. That is licensed demo
 * media and must not be committed, so the mark below is first-party artwork
 * sized to the same slot.
 */
@Component({
  selector: 'app-auth-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tagus-form app-auth-form">
      <div class="app-auth-form__title">
        <div class="app-auth-form__heading">
          <h1>{{ title() }}</h1>
          <span class="app-auth-form__mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M12 2 2 7l10 5 10-5-10-5Z" />
              <path d="M2 12l10 5 10-5" opacity="0.7" />
              <path d="M2 17l10 5 10-5" opacity="0.4" />
            </svg>
          </span>
        </div>
        @if (subtitle()) {
          <p class="app-muted">{{ subtitle() }}</p>
        }
      </div>

      <ng-content />
    </div>
  `,
})
export class AuthCardComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
}
