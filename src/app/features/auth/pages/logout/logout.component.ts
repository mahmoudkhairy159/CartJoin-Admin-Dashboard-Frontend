import { Component, OnInit, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';

@Component({
  selector: 'app-logout',
  standalone: true,
  imports: [TranslatePipe, MatButtonModule, RouterLink, AuthCardComponent],
  // Ported from Tagus's `authentication/logout` box, reduced to the blank-page
  // minimum: the demo logos and coffee illustration are licensed media and are
  // not ported, and this screen is transitional — sign-out is already in
  // flight — so the CTA is an escape hatch for a redirect that never lands,
  // not the primary path.
  template: `
    <app-auth-card
      [title]="'auth.signingOut' | translate"
      [subtitle]="'auth.signedOutCopy' | translate"
    >
      <div class="text-center" role="status">
        <a mat-flat-button class="tagus d-block fw-semibold" routerLink="/auth/login">
          {{ 'auth.login.submit' | translate }}
        </a>
      </div>
    </app-auth-card>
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
