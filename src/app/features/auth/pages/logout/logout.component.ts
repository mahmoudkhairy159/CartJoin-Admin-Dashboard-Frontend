import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';

@Component({
  selector: 'app-logout',
  standalone: true,
  imports: [TranslatePipe],
  template: `<p role="status">{{ 'auth.signingOut' | translate }}</p>`,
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
