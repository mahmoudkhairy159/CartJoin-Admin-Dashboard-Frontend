import { Component, inject, input } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { TranslatePipe } from '@ngx-translate/core';

import { APP_LANGUAGES, AppLanguage, I18nService } from '@core/i18n/i18n.service';

/**
 * Shared so it can appear on the auth pages as well as the dashboard header.
 * Without it on the auth layout an Arabic-preferring administrator has no way
 * to switch language until after signing in.
 *
 * The header wants Tagus's `.language-menu-dropdown` — a round icon button
 * opening a menu — while the auth layout has room for the choices inline, so
 * `variant` picks between the two presentations.
 *
 * Tagus keys its language menu on flag images. Those are demo assets we cannot
 * commit, and a flag is a country rather than a language, so this uses a globe
 * with the language endonym instead.
 */
@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [MatMenuModule, TranslatePipe],
  template: `
    @if (variant() === 'menu') {
      <button
        type="button"
        class="header-icon-btn"
        [matMenuTriggerFor]="languageMenu"
        [attr.aria-label]="'nav.language' | translate"
      >
        <i class="ri-global-line" aria-hidden="true"></i>
      </button>

      <mat-menu #languageMenu="matMenu" class="app-menu-dropdown" xPosition="before">
        @for (language of languages; track language) {
          <button
            mat-menu-item
            type="button"
            [class.is-active]="i18n.language() === language"
            [attr.lang]="language"
            (click)="i18n.use(language)"
          >
            @if (i18n.language() === language) {
              <i class="ri-check-line" aria-hidden="true"></i>
            }
            <span>{{ label(language) | translate }}</span>
          </button>
        }
      </mat-menu>
    } @else {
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
    }
  `,
  styles: `
    .language-switcher {
      display: inline-flex;
      gap: var(--app-space-1);
    }

    .language-switcher button {
      padding: var(--app-space-1) var(--app-space-3);
      color: inherit;
      background: transparent;
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-md);
      cursor: pointer;
    }

    .language-switcher .is-active {
      color: var(--app-color-primary);
      border-color: var(--app-color-primary);
      font-weight: 600;
    }
  `,
})
export class LanguageSwitcherComponent {
  readonly i18n = inject(I18nService);
  readonly languages = APP_LANGUAGES;

  readonly variant = input<'menu' | 'inline'>('inline');

  label(language: AppLanguage): string {
    return language === 'ar' ? 'appearance.languageArabic' : 'appearance.languageEnglish';
  }
}
