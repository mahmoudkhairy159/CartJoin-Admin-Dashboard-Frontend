import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * The pill navigation from Tagus's account screen, which groups the settings
 * sub-pages under one card header. Our equivalents are the three profile
 * routes, so this replaces the three unrelated standalone pages with a single
 * navigable surface.
 */
@Component({
  selector: 'app-settings-tabs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, TranslatePipe],
  template: `
    <nav [attr.aria-label]="'profile.settings' | translate">
      <ul class="ps-0 mt-0">
        <li>
          <a
            routerLink="/profile"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{ exact: true }"
          >
            {{ 'profile.title' | translate }}
          </a>
        </li>
        <li>
          <a routerLink="/profile/change-password" routerLinkActive="active">
            {{ 'profile.changePassword.title' | translate }}
          </a>
        </li>
        <li>
          <a routerLink="/profile/devices" routerLinkActive="active">
            {{ 'profile.devices.title' | translate }}
          </a>
        </li>
      </ul>
    </nav>
  `,
  styles: `
    @use '../../../../styles/cartjoin-tokens' as cj;
    /* Ported from Tagus pages/account/account.component.scss (nav block).
       Tagus ships .component-dark-theme / .component-rtl-enabled wrappers; the
       ported ThemeService toggles body classes instead, and logical properties
       collapse the mirrored RTL copy into one rule. */
    ul {
      list-style-type: none;
      margin-block-end: 15px;
      padding: 0;
    }

    li {
      display: inline-block;
      margin-block-end: 15px;
      margin-inline-end: 15px;

      &:last-child {
        margin-inline-end: 0;
      }
    }

    a {
      display: inline-block;
      padding: 10px 25px;
      color: var(--paragraphColor);
      background-color: var(--appMutedFillColor);
      border-radius: var(--cj-radius-sm);
      font: {
        size: var(--fontSize);
        weight: 500;
      }
      text-decoration: none;
      transition:
        color var(--app-motion-duration) var(--app-motion-ease),
        background-color var(--app-motion-duration) var(--app-motion-ease),
        border-color var(--app-motion-duration) var(--app-motion-ease),
        box-shadow var(--app-motion-duration) var(--app-motion-ease),
        transform var(--app-motion-duration) var(--app-motion-ease),
        opacity var(--app-motion-duration) var(--app-motion-ease);

      &:hover,
      &.active {
        background-color: var(--appAccentFillColor);
        color: var(--cj-on-accent);
      }
    }

    :host-context(body.dark-theme) {
      a {
        color: var(--appTextColor);
        background-color: var(--appElevatedSurfaceColor);

        &:hover,
        &.active {
          background-color: var(--appAccentFillColor);
          color: var(--cj-on-accent);
        }
      }
    }

    @include cj.cj-down(md) {
      a {
        font-size: var(--cj-text-md);
      }
    }
  `,
})
export class SettingsTabsComponent {}
