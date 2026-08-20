import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { TranslatePipe } from '@ngx-translate/core';

import { APP_LANGUAGES, AppLanguage, I18nService } from '@core/i18n/i18n.service';

/**
 * Shared so it can appear on the auth pages as well as the dashboard header.
 * Without it on the auth layout an Arabic-preferring administrator has no way
 * to switch language until after signing in.
 *
 * The header variant follows Tagus's `.language-menu-dropdown` (a menu opened
 * from a header button); the auth layout has room for the choices inline, so
 * `variant` picks between the two presentations.
 *
 * Tagus keys its language menu on flag images. Those are demo assets we cannot
 * commit, and a flag is a country rather than a language, so this uses a globe
 * icon with the language endonym instead — the active language is marked with
 * a check in the slot the flag occupies in Tagus.
 */
@Component({
  selector: 'app-language-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [MatButtonModule, MatMenuModule, TranslatePipe],
  template: `
    @if (variant() === 'menu') {
      <button
        type="button"
        mat-icon-button
        class="btn p-0 border-none rounded-circle position-relative"
        [matMenuTriggerFor]="languageMenu"
        [attr.aria-label]="'nav.language' | translate"
      >
        <i class="ri-global-line" aria-hidden="true"></i>
      </button>

      <mat-menu #languageMenu="matMenu" class="language-menu-dropdown" xPosition="after">
        <ul class="m-0">
          @for (language of languages; track language) {
            <li>
              <button
                type="button"
                class="d-flex align-items-center border-none"
                [attr.lang]="language"
                [attr.aria-current]="i18n.language() === language ? 'true' : null"
                (click)="i18n.use(language)"
              >
                @if (i18n.language() === language) {
                  <i class="ri-check-line" aria-hidden="true"></i>
                }
                {{ label(language) | translate }}
              </button>
            </li>
          }
        </ul>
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
    /* The check sits in the slot Tagus reserves for the flag image. These
       selectors still match inside the menu overlay because the markup is
       declared in this template (emulated encapsulation attributes). */
    .language-menu-dropdown li {
      position: relative;
    }

    .language-menu-dropdown button i {
      position: absolute;
      inset-inline-start: 13px;
      inset-block-start: 50%;
      transform: translateY(-50%);
      color: var(--heraBlueColor);
      font-size: 16px;
      line-height: 1;
    }

    /* One segmented control rather than two loose outlined chips: the choices
       are mutually exclusive, so they read better as segments of a single
       track with the active one filled. */
    .language-switcher {
      display: inline-flex;
      gap: 2px;
      padding: 3px;
      background-color: #f4f4f4;
      border-radius: 8px;
    }

    .language-switcher button {
      padding: 5px 16px;
      color: var(--paragraphColor);
      background: transparent;
      border: none;
      border-radius: 6px;
      font-size: 13.5px;
      font-weight: 500;
      cursor: pointer;
      transition: var(--transition);
    }

    .language-switcher button:hover:not(.is-active) {
      color: var(--blackColor);
    }

    .language-switcher .is-active {
      color: var(--heraBlueColor);
      background-color: var(--whiteColor);
      font-weight: 600;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    }

    :host-context(body.dark-theme) {
      .language-switcher {
        background-color: #1e2227;
      }

      .language-switcher button {
        color: #828690;
      }

      .language-switcher button:hover:not(.is-active) {
        color: var(--whiteColor);
      }

      .language-switcher .is-active {
        color: var(--whiteColor);
        background-color: var(--heraBlueColor);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .language-switcher button {
        transition: none;
      }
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
