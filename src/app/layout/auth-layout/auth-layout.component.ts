import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { LanguageSwitcherComponent } from '@shared/components/language-switcher/language-switcher.component';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [RouterOutlet, LanguageSwitcherComponent],
  template: `
    <main class="auth-layout">
      <section class="auth-layout__content">
        <router-outlet />
        <app-language-switcher />
      </section>
    </main>
  `,
  styles: `
    .auth-layout {
      display: grid;
      min-height: 100vh;
      place-items: center;
      padding: 50px var(--app-space-6);
      background: var(--app-color-canvas);
    }

    .auth-layout__content {
      width: min(100%, 510px);
    }

    .auth-layout__content app-language-switcher {
      display: flex;
      justify-content: center;
      margin-block-start: 25px;
      padding-block-start: var(--app-space-4);
      border-block-start: 1px solid var(--app-color-border);
    }

    @media (max-width: 767px) {
      .auth-layout {
        padding-inline: var(--app-space-4);
      }
    }
  `,
})
export class AuthLayoutComponent {}
