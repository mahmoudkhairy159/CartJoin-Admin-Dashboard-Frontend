import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { ThemeService } from '@core/preferences/theme.service';
import { SessionStore } from '@core/auth/session.store';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    <header [class.header--dark]="theme.state().headerDark">
      <div>
        <strong>{{ session.admin()?.name ?? ('profile.fallbackName' | translate) }}</strong>
        <span>{{ session.admin()?.email ?? '' }}</span>
      </div>
      <nav [attr.aria-label]="'nav.account' | translate">
        <select
          [value]="i18n.language()"
          [attr.aria-label]="'nav.language' | translate"
          (change)="changeLanguage($event)"
        >
          <option value="en">{{ 'appearance.languageEnglish' | translate }}</option>
          <option value="ar">{{ 'appearance.languageArabic' | translate }}</option>
        </select>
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
  readonly i18n = inject(I18nService);
  readonly theme = inject(ThemeService);
  readonly session = inject(SessionStore);

  changeLanguage(event: Event): void {
    const language = (event.target as HTMLSelectElement).value;
    if (language === 'en' || language === 'ar') {
      this.i18n.use(language);
    }
  }
}
