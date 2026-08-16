import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';
import { ThemeService } from '@core/preferences/theme.service';
import { SessionStore } from '@core/auth/session.store';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, TranslatePipe, LanguageSwitcherComponent],
  template: `
    <header [class.header--dark]="theme.state().headerDark">
      <div>
        <strong>{{ session.admin()?.name ?? ('profile.fallbackName' | translate) }}</strong>
        <span>{{ session.admin()?.email ?? '' }}</span>
      </div>
      <nav [attr.aria-label]="'nav.account' | translate">
        <app-language-switcher />
        <button
          type="button"
          class="icon-button"
          (click)="theme.toggleAppearance()"
          [attr.aria-label]="
            (theme.state().appearance === 'dark' ? 'appearance.useLight' : 'appearance.useDark')
              | translate
          "
        >
          <i
            [class]="theme.state().appearance === 'dark' ? 'ri-sun-line' : 'ri-moon-line'"
            aria-hidden="true"
          ></i>
        </button>
        <a routerLink="/profile">{{ 'profile.title' | translate }}</a>
        <a routerLink="/auth/logout">{{ 'auth.logout' | translate }}</a>
      </nav>
    </header>
  `,
  styles: `
    /*
     * Tagus's '.header-area': fixed to the top, floating clear of the sidebar
     * with the same gutter as the content, rounded on its bottom corners only.
     * The inline offsets track '--shell-offset' from the layout so the header
     * follows the sidebar when it collapses.
     */
    header {
      position: fixed;
      inset-block-start: 0;
      inset-inline: var(--shell-offset, var(--app-shell-offset)) var(--app-shell-gutter);
      z-index: 22;
      display: flex;
      min-height: var(--app-header-height);
      align-items: center;
      justify-content: space-between;
      gap: var(--app-space-4);
      padding: 20px 25px;
      background: var(--app-color-surface);
      border-end-start-radius: var(--app-radius-shell);
      border-end-end-radius: var(--app-radius-shell);
      box-shadow: var(--app-shadow-shell);
      transition: inset-inline 0.3s ease;
    }

    :host-context(.dashboard-layout--right) header {
      inset-inline: var(--app-shell-gutter) var(--shell-offset, var(--app-shell-offset));
    }

    .header--dark {
      background: #0d1015;
      color: #eef4fa;
    }

    @media (max-width: 767px) {
      header {
        inset-inline: var(--app-space-4);
        padding: var(--app-space-3) var(--app-space-4);
      }

      :host-context(.dashboard-layout--right) header {
        inset-inline: var(--app-space-4);
      }
    }

    div {
      display: grid;
    }

    span {
      color: var(--app-color-muted);
      font-size: 0.875rem;
    }

    nav {
      display: flex;
      flex-wrap: wrap;
      gap: var(--app-space-3);
      align-items: center;
    }

    a {
      color: inherit;
      text-decoration: none;
    }

    .icon-button {
      display: inline-grid;
      width: 2.25rem;
      height: 2.25rem;
      place-items: center;
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-md);
      color: inherit;
      background: transparent;
      cursor: pointer;
    }
  `,
})
export class HeaderComponent {
  readonly theme = inject(ThemeService);
  readonly session = inject(SessionStore);
}
