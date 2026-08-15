import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { ThemeService } from '@core/preferences/theme.service';
import { CustomizerComponent } from '@layout/customizer/customizer.component';
import { FooterComponent } from '@layout/footer/footer.component';
import { HeaderComponent } from '@layout/header/header.component';
import { PageHeaderComponent } from '@layout/page-header/page-header.component';
import { SidebarComponent } from '@layout/sidebar/sidebar.component';

@Component({
  selector: 'app-dashboard-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    SidebarComponent,
    HeaderComponent,
    FooterComponent,
    CustomizerComponent,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <a class="skip-link" href="#app-main-content">{{ 'actions.skipToContent' | translate }}</a>
    <div
      class="dashboard-layout"
      [class.dashboard-layout--right]="theme.state().sidebarRight"
      [class.dashboard-layout--hidden]="theme.state().sidebarHidden"
    >
      <app-sidebar />
      <div class="dashboard-layout__main">
        <app-header />
        <main id="app-main-content" tabindex="-1" class="dashboard-layout__content">
          <app-page-header />
          <router-outlet />
        </main>
        <app-footer />
      </div>
      <app-customizer />
    </div>
  `,
  styles: `
    .skip-link {
      position: absolute;
      inset-inline-start: var(--app-space-4);
      inset-block-start: -100vh;
      z-index: 100;
      padding: var(--app-space-2) var(--app-space-4);
      background: var(--app-color-surface);
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-md);
    }

    .skip-link:focus-visible {
      inset-block-start: var(--app-space-4);
    }

    .dashboard-layout {
      display: grid;
      grid-template-columns: var(--app-sidebar-width) minmax(0, 1fr);
      min-height: 100vh;
    }

    .dashboard-layout--right {
      grid-template-columns: minmax(0, 1fr) var(--app-sidebar-width);
    }

    .dashboard-layout--right app-sidebar {
      order: 2;
    }

    .dashboard-layout--hidden {
      grid-template-columns: minmax(0, 1fr);
    }

    .dashboard-layout--hidden app-sidebar {
      display: none;
    }

    .dashboard-layout__main {
      display: grid;
      min-width: 0;
      grid-template-rows: auto 1fr auto;
    }

    .dashboard-layout__content {
      display: grid;
      align-content: start;
      gap: var(--app-space-6);
      padding: var(--app-space-6);
    }

    @media (max-width: 1199px) {
      .dashboard-layout {
        grid-template-columns: 4.5rem minmax(0, 1fr);
      }
    }

    @media (max-width: 991px) {
      .dashboard-layout,
      .dashboard-layout--right {
        grid-template-columns: minmax(0, 1fr);
      }

      app-sidebar {
        display: none;
      }
    }
  `,
})
export class DashboardLayoutComponent {
  readonly theme = inject(ThemeService);
}
