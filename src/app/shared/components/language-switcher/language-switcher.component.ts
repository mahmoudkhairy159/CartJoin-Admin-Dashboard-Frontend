import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { APP_LANGUAGES, AppLanguage, I18nService } from '@core/i18n/i18n.service';

/**
 * Shared so it can appear on the auth pages as well as the dashboard header.
 * Without it on the auth layout an Arabic-preferring administrator has no way
 * to switch language until after signing in.
 */
@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <div class="language-switcher" role="group" [attr.aria-label]="'nav.language' | translate">
      @for (language of languages; track language) {
        <button
          type="button"
          [class.is-active]="i18n.language() === language"
          [attr.aria-pressed]="i18n.language() === language"
          [attr.lang]="language"
          (click)="i18n.use(language)"
        >
          {{ label(language) | translate }}
        </button>
      }
    </div>
  `,
  styles: `
    .language-switcher {
      display: inline-flex;
      gap: var(--app-space-1);
    }

    button {
      padding: var(--app-space-1) var(--app-space-3);
      color: inherit;
      background: transparent;
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-md);
      cursor: pointer;
    }

    .is-active {
      color: var(--app-color-primary);
      border-color: var(--app-color-primary);
      font-weight: 600;
    }
  `,
})
export class LanguageSwitcherComponent {
  readonly i18n = inject(I18nService);
  readonly languages = APP_LANGUAGES;

  label(language: AppLanguage): string {
    return language === 'ar' ? 'appearance.languageArabic' : 'appearance.languageEnglish';
  }
}
