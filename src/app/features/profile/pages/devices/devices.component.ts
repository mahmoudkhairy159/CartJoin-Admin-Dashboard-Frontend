import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { DeviceIdentityService } from '@core/preferences/device-identity.service';
import { SettingsTabsComponent } from '@features/profile/components/settings-tabs.component';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';

type DevicesStatus = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-devices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    BidiTranslateComponent,
    MatButtonModule,
    MatCardModule,
    TranslatePipe,
    SettingsTabsComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
  ],
  template: `
    <mat-card class="mb-25 tagus-card">
      <mat-card-header class="border-bottom">
        <h5 class="mb-0">{{ 'profile.settings' | translate }}</h5>
      </mat-card-header>

      <mat-card-content>
        <app-settings-tabs />

        <div
          class="devices__header d-flex align-items-center justify-content-space-between flex-wrap"
        >
          <h5 class="fw-semibold mb-0">{{ 'profile.devices.title' | translate }}</h5>
          @if (status() === 'ready' && devices().length > 0) {
            <button
              mat-flat-button
              class="tagus action-button action-button--primary"
              type="button"
              [disabled]="busy() || isCurrentBrowserRegistered()"
              [attr.aria-busy]="busy()"
              (click)="register()"
            >
              {{ 'profile.devices.register' | translate }}
            </button>
          }
        </div>

        @if (status() === 'loading') {
          <app-loading-block layout="cards" [label]="'profile.devices.loading' | translate" />
        } @else if (status() === 'error') {
          <app-error-state
            [title]="'profile.devices.loadFailed' | translate"
            [message]="loadError() ?? 'errors.generic' | translate"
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
          <p class="muted-color devices__summary">
            <app-bidi-translate
              key="profile.devices.count"
              [params]="{ count: devices().length }"
            />
          </p>
          <p class="muted-color devices__summary">
            {{
              (isCurrentBrowserRegistered()
                ? 'profile.devices.currentRegistered'
                : 'profile.devices.currentMissing'
              ) | translate
            }}
          </p>

          <ul class="devices__list">
            @for (deviceId of devices(); track deviceId) {
              <li class="devices__item">
                <div class="devices__meta">
                  <span class="d-block mb-5 fw-semibold">
                    {{ 'profile.devices.tokenLabel' | translate }}
                    @if (deviceId === currentDeviceId) {
                      <span class="devices__badge">{{
                        'profile.devices.currentBadge' | translate
                      }}</span>
                    }
                  </span>
                  <code class="devices__token" [title]="deviceId">{{ truncateId(deviceId) }}</code>
                </div>
              </li>
            }
          </ul>

          @if (!isCurrentBrowserRegistered()) {
            <button
              mat-flat-button
              class="tagus action-button action-button--primary"
              type="button"
              [disabled]="busy()"
              [attr.aria-busy]="busy()"
              (click)="register()"
            >
              {{ 'profile.devices.register' | translate }}
            </button>
          }
        }

        <p aria-live="polite" class="muted-color">
          @if (statusMessage(); as message) {
            {{ message | translate }}
          }
        </p>
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .devices__header {
      gap: 12px;
      margin-block-end: 16px;
    }

    .devices__summary {
      margin-block: 0 8px;
    }

    .devices__list {
      display: grid;
      gap: 12px;
      margin: 16px 0;
      padding: 0;
      list-style: none;
    }

    .devices__item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 16px;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--cj-radius-md);
      background: var(--whiteColor);
    }

    .devices__meta {
      min-width: 0;
    }

    .devices__token {
      display: block;
      overflow: hidden;
      color: var(--paragraphColor);
      font-size: var(--cj-text-sm);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .devices__badge {
      display: inline-block;
      margin-inline-start: 8px;
      padding: 2px 8px;
      border-radius: var(--cj-radius-sm);
      background: var(--appNeutralSoftColor);
      color: var(--heraBlueColor);
      font-size: var(--cj-text-xs);
      font-weight: 500;
      vertical-align: middle;
    }

    :host-context(body.dark-theme) .devices__item {
      border-color: var(--appControlBorderColor);
      background: var(--appElevatedSurfaceColor);
    }
  `,
  /* Card shell ported from Tagus pages/account + security Login History row
     density. Backend returns opaque device id strings only — no name/location/
     logout without a richer contract. */
})
export class DevicesComponent implements OnInit {
  private readonly profileApi = inject(ProfileApiService);
  private readonly identity = inject(DeviceIdentityService);
  private readonly submitState = createAsyncFormSubmit();
  private readonly destroyRef = inject(DestroyRef);

  readonly devices = signal<readonly string[]>([]);
  readonly busy = this.submitState.busy;
  readonly loadError = signal<string | null>(null);
  readonly statusMessage = this.submitState.formError;
  readonly status = signal<DevicesStatus>('loading');
  readonly currentDeviceId = this.identity.deviceId;

  ngOnInit(): void {
    this.load();
  }

  isCurrentBrowserRegistered(): boolean {
    return this.devices().includes(this.identity.deviceId);
  }

  truncateId(deviceId: string): string {
    if (deviceId.length <= 20) {
      return deviceId;
    }

    return `${deviceId.slice(0, 10)}…${deviceId.slice(-6)}`;
  }

  register(): void {
    if (!this.submitState.beginRequest()) {
      return;
    }

    this.profileApi
      .registerDevice({ token: this.identity.deviceId, device_id: this.identity.deviceId })
      .pipe(takeUntilDestroyed(this.destroyRef))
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
    this.status.set(this.devices().length > 0 ? 'ready' : 'loading');
    this.loadError.set(null);
    this.profileApi
      .devices()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (devices) => {
          this.devices.set(devices ?? []);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }
}
