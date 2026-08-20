import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';

/**
 * Dedicated host for the Tagus `blank-page` surfaces (plan §8.2): no sidebar,
 * header, footer or customizer — the shell is hidden by routing rather than by
 * Tagus's `router.url` check. The auth screens themselves render Tagus's
 * centered `.tagus-form` card (`h-100vh pt-50 pb-50` + `d-table` pattern).
 */
@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [RouterOutlet, LanguageSwitcherComponent],
  template: `
    <main class="auth-layout">
      <div class="d-table w-100 h-100vh pt-50 pb-50">
        <div class="d-table-cell">
          <div class="auth-layout__content">
            <router-outlet />
            <app-language-switcher />
          </div>
        </div>
      </div>
    </main>
  `,
  styles: `
    .auth-layout__content {
      width: min(100%, 510px);
      margin-inline: auto;
    }

    app-language-switcher {
      display: flex;
      justify-content: center;
      margin-block-start: 25px;
      padding-block-start: 20px;
      border-block-start: 1px solid #e9e9f0;
    }

    :host-context(body.dark-theme) app-language-switcher {
      border-block-start-color: rgba(255, 255, 255, 0.1);
    }
  `,
})
export class AuthLayoutComponent {}
