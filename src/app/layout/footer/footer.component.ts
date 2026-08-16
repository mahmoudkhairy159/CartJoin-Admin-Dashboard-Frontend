import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [TranslatePipe],
  template: `<footer>{{ 'nav.footer' | translate }}</footer>`,
  styles: `
    /*
     * Tagus's '.footer-area': a centred surface card that sits flush with the
     * bottom of the content column, rounded on its top corners only.
     */
    footer {
      margin-block-start: var(--app-space-6);
      padding: 25px;
      color: var(--app-color-muted);
      text-align: center;
      background: var(--app-color-surface);
      border-start-start-radius: var(--app-radius-shell);
      border-start-end-radius: var(--app-radius-shell);
      box-shadow: var(--app-shadow-shell);
    }

    :host-context(html.app-card-square) footer {
      border-radius: 0;
    }

    @media (max-width: 767px) {
      footer {
        padding: 15px;
      }
    }
  `,
})
export class FooterComponent {}
