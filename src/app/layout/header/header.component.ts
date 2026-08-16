import { Component, computed, inject } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';
import { I18nService } from '@core/i18n/i18n.service';
import { ThemeService } from '@core/preferences/theme.service';
import { SessionStore } from '@core/auth/session.store';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [MatMenuModule, RouterLink, TranslatePipe, LanguageSwitcherComponent],
  template: `
    <header [class.header--dark]="theme.state().headerDark">
      <div class="header__left">
        <button
          type="button"
          class="burger-menu"
          [class.active]="theme.state().sidebarHidden"
          [attr.aria-pressed]="theme.state().sidebarHidden"
          [attr.aria-label]="'nav.toggleSidebar' | translate"
          (click)="toggleSidebar()"
        >
          <span class="top-bar"></span>
          <span class="middle-bar"></span>
          <span class="bottom-bar"></span>
        </button>
      </div>

      <nav class="header__right" [attr.aria-label]="'nav.account' | translate">
        <app-language-switcher variant="menu" />

        <button
          type="button"
          class="header-icon-btn"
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

        <div class="date-btn">
          <i class="ri-calendar-line" aria-hidden="true"></i>
          {{ formattedDate() }}
        </div>

        <button
          type="button"
          class="profile-btn"
          [matMenuTriggerFor]="profileMenu"
          [attr.aria-label]="'nav.account' | translate"
        >
          <span class="profile-btn__avatar" aria-hidden="true">
            @if (imageUrl(); as url) {
              <img [src]="url" alt="" />
            } @else {
              {{ initials() }}
            }
          </span>
          <span class="profile-btn__text">
            <span class="profile-btn__role">{{ roleName() }}</span>
            <span class="profile-btn__name">{{ displayName() }}</span>
          </span>
          <i class="ri-arrow-down-s-line" aria-hidden="true"></i>
        </button>

        <mat-menu #profileMenu="matMenu" class="app-menu-dropdown" xPosition="before">
          <a mat-menu-item routerLink="/profile">
            <i class="ri-user-3-line" aria-hidden="true"></i>
            <span>{{ 'profile.title' | translate }}</span>
          </a>
          <a mat-menu-item routerLink="/profile/change-password">
            <i class="ri-lock-line" aria-hidden="true"></i>
            <span>{{ 'profile.changePassword.title' | translate }}</span>
          </a>
          <a mat-menu-item routerLink="/profile/devices">
            <i class="ri-settings-3-line" aria-hidden="true"></i>
            <span>{{ 'profile.devices.title' | translate }}</span>
          </a>
          <a mat-menu-item class="mat-mdc-menu-item--danger" routerLink="/auth/logout">
            <i class="ri-shut-down-line" aria-hidden="true"></i>
            <span>{{ 'auth.logout' | translate }}</span>
          </a>
        </mat-menu>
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

    .header__left,
    .header__right {
      display: flex;
      align-items: center;
      gap: 15px;
    }

    /* Tagus's three-bar burger, which folds into an X while collapsed. */
    .burger-menu {
      padding: 0;
      background: none;
      border: none;
      cursor: pointer;
    }

    .burger-menu span {
      display: block;
      width: 25px;
      height: 1px;
      margin: 6px 0;
      background: currentcolor;
      transition: 0.3s;
    }

    .burger-menu.active .top-bar {
      transform: rotate(45deg);
      transform-origin: 10% 10%;
    }

    .burger-menu.active .middle-bar {
      opacity: 0;
    }

    .burger-menu.active .bottom-bar {
      margin-top: 5px;
      transform: rotate(-45deg);
      transform-origin: 10% 90%;
    }

    .date-btn {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 11px 15px;
      color: var(--app-color-primary);
      border: 1px solid var(--app-color-border);
      border-radius: 4px;
      font-size: 0.9375rem;
      font-weight: 600;
      white-space: nowrap;
    }

    /* Tagus's '.profile-btn': avatar, stacked role/name, trailing chevron. */
    .profile-btn {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 2px;
      color: inherit;
      background: none;
      border: none;
      text-align: start;
      cursor: pointer;
    }

    .profile-btn__avatar {
      display: grid;
      width: 45px;
      height: 45px;
      flex: 0 0 auto;
      place-items: center;
      overflow: hidden;
      color: var(--app-color-primary-contrast);
      background: var(--app-color-primary);
      border-radius: 50%;
      font-size: 0.9375rem;
      font-weight: 700;
    }

    .profile-btn__avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .profile-btn__text {
      display: grid;
      line-height: 1.3;
    }

    .profile-btn__role {
      color: var(--app-color-muted);
      font-size: 0.8125rem;
    }

    .profile-btn__name {
      color: inherit;
      font-size: 1rem;
      font-weight: 600;
    }

    /* Tagus drops the date at lg and the name beside the avatar on mobile. */
    @media (max-width: 1199px) {
      .date-btn {
        display: none;
      }
    }

    @media (max-width: 767px) {
      .header__left,
      .header__right {
        gap: 10px;
      }

      .profile-btn__text {
        display: none;
      }
    }
  `,
})
export class HeaderComponent {
  readonly theme = inject(ThemeService);
  readonly i18n = inject(I18nService);
  readonly session = inject(SessionStore);

  private readonly today = new Date();

  /**
   * `Intl` rather than `DatePipe`: Angular ships only `en` locale data, so the
   * pipe printed an English month under Arabic unless locale data is
   * registered per locale. The platform formatter needs no registration.
   */
  readonly formattedDate = computed(() =>
    new Intl.DateTimeFormat(this.i18n.language(), {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(this.today),
  );

  readonly displayName = computed(() => this.session.admin()?.name ?? '');
  readonly imageUrl = computed(() => this.session.admin()?.image_url ?? null);
  readonly roleName = computed(() => this.session.admin()?.role?.name ?? '');

  readonly initials = computed(() => {
    const name = this.displayName().trim();
    if (!name) {
      return '?';
    }

    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  });

  toggleSidebar(): void {
    this.theme.update('sidebarHidden', !this.theme.state().sidebarHidden);
  }
}
