import { Component, OnInit, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';

@Component({
  selector: 'app-logout',
  standalone: true,
  imports: [TranslatePipe, MatButtonModule, RouterLink],
  // Ported from Tagus's `authentication/logout` box. Unlike the template this
  // screen is transitional — sign-out is already in flight — so the CTA is an
  // escape hatch for a redirect that never lands, not the primary path.
  template: `
    <div class="app-auth-notice" role="status">
      <span class="app-auth-form__mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path d="M16 17l5-5-5-5" />
          <path d="M21 12H9" />
          <path d="M12 19H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h7" />
        </svg>
      </span>
      <h1>{{ 'auth.signingOut' | translate }}</h1>
      <p class="app-muted">{{ 'auth.signedOutCopy' | translate }}</p>
      <a mat-flat-button color="primary" routerLink="/auth/login">
        {{ 'auth.login.submit' | translate }}
      </a>
    </div>
  `,
})
export class LogoutComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  ngOnInit(): void {
    // `logout()` swallows transport failures and always clears the session, so
    // the redirect must not be conditional on a successful server round-trip.
    this.auth.logout().subscribe({
      next: () => void this.router.navigate(['/auth/login']),
      error: () => void this.router.navigate(['/auth/login']),
    });
  }
}
