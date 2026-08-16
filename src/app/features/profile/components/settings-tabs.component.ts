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
    <nav class="settings-tabs" [attr.aria-label]="'profile.title' | translate">
      <ul>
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
    .settings-tabs ul {
      display: flex;
      flex-wrap: wrap;
      gap: 15px;
      margin: 0 0 15px;
      padding: 0;
      list-style: none;
    }

    /* Tagus: 10px/25px pills, 5px radius, filling with primary when active. */
    .settings-tabs a {
      display: inline-block;
      padding: 10px 25px;
      color: var(--app-color-muted);
      background: var(--app-color-surface-muted);
      border-radius: 5px;
      font-size: 0.9375rem;
      font-weight: 600;
      text-decoration: none;
      transition: 0.3s;
    }

    .settings-tabs a:hover,
    .settings-tabs a.active {
      color: var(--app-color-primary-contrast);
      background: var(--app-color-primary);
    }

    @media (max-width: 767px) {
      .settings-tabs a {
        padding: 8px 16px;
        font-size: 0.875rem;
      }
    }
  `,
})
export class SettingsTabsComponent {}
