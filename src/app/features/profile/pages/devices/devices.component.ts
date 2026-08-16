import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { DeviceIdentityService } from '@core/preferences/device-identity.service';
import { SettingsTabsComponent } from '@features/profile/components/settings-tabs.component';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';

@Component({
  selector: 'app-devices',
  standalone: true,
  imports: [
    MatButtonModule,
    TranslatePipe,
    SettingsTabsComponent,
    EmptyStateComponent,
    ErrorStateComponent,
  ],
  template: `
    <section class="app-panel">
      <div class="app-panel__body app-stack">
        <app-settings-tabs />
        <h2>{{ 'profile.devices.title' | translate }}</h2>

        @if (loadError(); as failure) {
          <app-error-state
            [title]="'profile.devices.loadFailed' | translate"
            [message]="failure"
            [retryLabel]="'actions.retry' | translate"
            (retry)="load()"
          />
        } @else if (devices().length === 0) {
          <app-empty-state
            [title]="'profile.devices.emptyTitle' | translate"
            [description]="'profile.devices.emptyDescription' | translate"
            [actionLabel]="'profile.devices.register' | translate"
            (action)="register()"
          />
        } @else {
          <p>{{ 'profile.devices.count' | translate }}: {{ devices().length }}</p>
          <p>
            {{
              (isCurrentBrowserRegistered()
                ? 'profile.devices.currentRegistered'
                : 'profile.devices.currentMissing'
              ) | translate
            }}
          </p>
          <button mat-flat-button type="button" [disabled]="busy()" (click)="register()">
            {{ 'profile.devices.register' | translate }}
          </button>
        }

        <p aria-live="polite" class="app-muted">
          @if (status(); as message) {
            {{ message | translate }}
          }
        </p>
      </div>
    </section>
  `,
})
export class DevicesComponent implements OnInit {
  private readonly profileApi = inject(ProfileApiService);
  private readonly identity = inject(DeviceIdentityService);
  private readonly submitState = createAsyncFormSubmit();

  readonly devices = signal<readonly string[]>([]);
  readonly busy = this.submitState.busy;
  readonly loadError = signal<string | null>(null);
  readonly status = this.submitState.formError;

  ngOnInit(): void {
    this.load();
  }

  isCurrentBrowserRegistered(): boolean {
    return this.devices().includes(this.identity.deviceId);
  }

  register(): void {
    if (!this.submitState.beginRequest()) {
      return;
    }

    this.profileApi
      .registerDevice({ token: this.identity.deviceId, device_id: this.identity.deviceId })
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.submitState.setFormError('profile.devices.registered');
          this.load();
        },
        error: (error: ApiError) => {
          this.submitState.fail(error, { defaultMessage: 'profile.devices.registerFailed' });
        },
      });
  }

  load(): void {
    this.loadError.set(null);
    this.profileApi.devices().subscribe({
      next: (devices) => this.devices.set(devices ?? []),
      error: (error: ApiError) => this.loadError.set(error.message),
    });
  }
}
