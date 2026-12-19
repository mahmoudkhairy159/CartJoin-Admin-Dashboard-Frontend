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
      <ul>
        <li>
          <a
            routerLink="/profile"
            routerLinkActive="active"
            ariaCurrentWhenActive="page"
            [routerLinkActiveOptions]="{ exact: true }"
          >
            {{ 'profile.title' | translate }}
          </a>
        </li>
        <li>
          <a
            routerLink="/profile/change-password"
            routerLinkActive="active"
            ariaCurrentWhenActive="page"
          >
            {{ 'profile.changePassword.title' | translate }}
          </a>
        </li>
        <li>
          <a routerLink="/profile/devices" routerLinkActive="active" ariaCurrentWhenActive="page">
            {{ 'profile.devices.title' | translate }}
          </a>
        </li>
      </ul>
    </nav>
  `,
  styles: `
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: var(--appSpace2);
      margin: 0 0 var(--appSpace5);
      padding: 0;
      list-style: none;
    }

    li {
      min-inline-size: 0;
      max-inline-size: 100%;
    }

    a {
      display: flex;
      align-items: center;
      min-block-size: var(--appTouchTarget);
      padding: var(--appSpace2) var(--appSpace3);
      border: var(--appHairlineWidth) solid var(--appBorderColor);
      border-radius: var(--appRadiusControl);
      background: var(--appMutedFillColor);
      color: var(--appTextColor);
      font-size: var(--appTextBody);
      font-weight: var(--cj-weight-medium);
      overflow-wrap: anywhere;

      &:hover {
        color: var(--appLinkColor);
        border-color: var(--appControlBorderColor);
      }

      &.active {
        color: var(--appLinkColor);
        background: var(--appPrimarySoftColor);
        border-color: currentColor;
        font-weight: var(--cj-weight-semibold);
      }
    }
  `,
})
export class SettingsTabsComponent {}
