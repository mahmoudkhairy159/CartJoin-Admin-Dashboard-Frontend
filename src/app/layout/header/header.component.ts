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
    header {
      display: flex;
      min-height: var(--app-header-height);
      align-items: center;
      justify-content: space-between;
      gap: var(--app-space-4);
      padding: 0 var(--app-space-6);
      background: var(--app-color-surface);
      border-bottom: 1px solid var(--app-color-border);
    }

    .header--dark {
      background: #101820;
      color: #eef4fa;
      border-color: #28364a;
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
