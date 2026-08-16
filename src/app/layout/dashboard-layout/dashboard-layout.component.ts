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

    /*
     * Tagus's shell is not a grid: the sidebar and header are 'position: fixed'
     * and the content column simply indents past them with padding. Porting the
     * geometry rather than approximating it with a grid is what makes the
     * rounded sidebar edge, the floating header and the footer card line up.
     *
     * Tagus ships a mirrored copy of every offset under '.rtl-enabled'; logical
     * properties collapse that to one rule, so only the sidebar *side* needs a
     * modifier.
     */
    .dashboard-layout {
      --shell-offset: var(--app-shell-offset);
    }

    .dashboard-layout--hidden {
      --shell-offset: var(--app-shell-offset-collapsed);
    }

    .dashboard-layout__main {
      display: flex;
      min-height: 100vh;
      flex-direction: column;
      overflow: hidden;
      padding-block: calc(var(--app-header-height) + var(--app-space-6)) 0;
      padding-inline: var(--shell-offset) var(--app-shell-gutter);
      transition: padding 0.3s ease;
    }

    /* Sidebar on the trailing edge: swap which side carries the wide indent. */
    .dashboard-layout--right .dashboard-layout__main {
      padding-inline: var(--app-shell-gutter) var(--shell-offset);
    }

    .dashboard-layout__content {
      display: grid;
      align-content: start;
      flex: 1;
      gap: var(--app-space-6);
    }

    @media (max-width: 1199px) {
      .dashboard-layout,
      .dashboard-layout--hidden {
        --shell-offset: var(--app-shell-gutter);
      }
    }

    @media (max-width: 767px) {
      .dashboard-layout,
      .dashboard-layout--hidden {
        --shell-offset: var(--app-space-4);
      }

      .dashboard-layout__main {
        padding-block-start: calc(var(--app-header-height) + var(--app-space-4));
        padding-inline: var(--app-space-4);
      }

      .dashboard-layout--right .dashboard-layout__main {
        padding-inline: var(--app-space-4);
      }
    }
  `,
})
export class DashboardLayoutComponent {
  readonly theme = inject(ThemeService);
}
