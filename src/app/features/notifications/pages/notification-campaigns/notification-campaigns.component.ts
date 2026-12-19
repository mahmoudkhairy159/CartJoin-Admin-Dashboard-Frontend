import { DatePipe, KeyValuePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, finalize } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import {
  NotificationCampaign,
  NotificationCampaignsApiService,
} from '../../services/notification-campaigns-api.service';

@Component({
  selector: 'app-notification-campaigns',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    KeyValuePipe,
    MatButtonModule,
    RouterLink,
    TranslatePipe,
    EntityCardComponent,
  ],
  templateUrl: './notification-campaigns.component.html',
  styles: [
    ':host { display: block; } .campaigns { display: grid; gap: 1rem; } .campaign-row, .actions { display: flex; gap: .75rem; align-items: center; flex-wrap: wrap; } .campaign-row { justify-content: space-between; padding-block: .75rem; border-block-end: 1px solid var(--mat-sys-outline-variant); }',
  ],
})
export class NotificationCampaignsComponent {
  private readonly i18n = inject(I18nService);
  private readonly api = inject(NotificationCampaignsApiService);
  private readonly session = inject(SessionStore);
  private readonly permissions = inject(PermissionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly confirm = createConfirmAction();

  readonly rows = signal<readonly NotificationCampaign[]>([]);
  readonly detail = signal<NotificationCampaign | null>(null);
  readonly language = this.i18n.language;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly lastPage = signal(1);
  readonly scheduleValue = signal('');
  readonly timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  readonly canManage = computed(() => this.allowed('notification-campaigns.manage'));
  readonly canSend = computed(() => this.allowed('notification-campaigns.send'));
  readonly canCancel = computed(() => this.allowed('notification-campaigns.cancel'));

  readonly selected = this.route.snapshot.paramMap.has('id')
    ? Number(this.route.snapshot.paramMap.get('id'))
    : null;

  constructor() {
    this.refresh();
  }

  refresh(page = this.page()): void {
    if (this.busy()) return;
    this.start();
    if (this.selected !== null) {
      this.api
        .show(this.selected)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.busy.set(false)),
        )
        .subscribe({
          next: (detail) => this.detail.set(detail ?? null),
          error: (error: ApiError) => this.handle(error),
        });
      return;
    }

    this.api
      .list(page)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.rows.set(result?.items ?? []);
          this.page.set(page);
          this.lastPage.set(result?.pagination.last_page ?? 1);
        },
        error: (error: ApiError) => this.handle(error),
      });
  }

  title(campaign: NotificationCampaign): string {
    return (
      campaign.translations[this.i18n.language()]?.title ??
      campaign.translations['en']?.title ??
      campaign.translations['ar']?.title ??
      '#' + campaign.id
    );
  }

  schedule(): void {
    const date = new Date(this.scheduleValue());
    const campaign = this.detail();
    if (!campaign || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      this.error.set('notifications.campaign.invalidTime');
      return;
    }
    this.mutate('schedule', () => this.api.schedule(campaign.id, date.toISOString()));
  }

  send(campaign: NotificationCampaign): void {
    this.mutate('send', () => this.api.send(campaign.id));
  }

  cancelAvailable(campaign: NotificationCampaign): boolean {
    return this.canCancel() && ['draft', 'scheduled', 'processing'].includes(campaign.status);
  }

  cancel(campaign: NotificationCampaign): void {
    this.mutate('cancel', () => this.api.cancel(campaign.id));
  }

  private mutate(
    kind: 'schedule' | 'send' | 'cancel',
    operation: () => Observable<NotificationCampaign | undefined>,
  ): void {
    if (this.busy()) return;
    const key = 'notifications.campaign.confirm.' + kind;
    this.confirm.run(
      { title: key + '.title', body: key + '.body', destructive: kind === 'cancel' },
      () => {
        this.start();
        return operation().pipe(finalize(() => this.busy.set(false)));
      },
      {
        success: key + '.success',
        onSuccess: () => {
          this.busy.set(false);
          this.refresh();
        },
        onError: (error) => {
          this.handle(error);
          return true;
        },
      },
    );
  }

  private start(): void {
    this.error.set('');
    this.busy.set(true);
  }

  private handle(error: ApiError): void {
    this.error.set(error.message || 'errors.generic');
  }

  private allowed(permission: PermissionKey): boolean {
    return this.permissions.hasAny(this.session.admin()?.role ?? null, permission);
  }
}
