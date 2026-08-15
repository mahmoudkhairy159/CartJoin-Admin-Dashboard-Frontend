import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [RouterOutlet],
  template: `
    <main class="auth-layout">
      <section class="auth-layout__panel">
        <router-outlet />
      </section>
    </main>
  `,
  styles: `
    .auth-layout {
      display: grid;
      min-height: 100vh;
      place-items: center;
      padding: var(--app-space-6);
      background:
        linear-gradient(135deg, rgb(34 81 201 / 10%), transparent 38%), var(--app-color-canvas);
    }

    .auth-layout__panel {
      width: min(100%, 29rem);
      padding: var(--app-space-6);
      background: var(--app-color-surface);
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-md);
      box-shadow: var(--app-shadow-md);
    }
  `,
})
export class AuthLayoutComponent {}
