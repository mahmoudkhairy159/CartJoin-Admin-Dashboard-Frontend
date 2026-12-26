import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';
import {
  NotificationTranslationsPayload,
  SendNotificationPayload,
} from '../models/notification.model';

export interface NotificationCampaign {
  id: number;
  status: 'draft' | 'scheduled' | 'processing' | 'completed' | 'partial' | 'failed' | 'cancelled';
  audience_mode: 'all' | 'selected';
  user_type: number;
  user_ids: number[] | null;
  channels: readonly string[];
  purpose: 'operational';
  notification_id: number | null;
  type: string;
  translations: NotificationTranslationsPayload;
  action_url: string | null;
  delivery_counts?: Record<string, Record<string, number>>;
  recipients_count: number;
  scheduled_at: string | null;
}

export interface NotificationCampaignPreview {
  estimated_recipients: number;
  translations: NotificationTranslationsPayload;
  action_url: string | null;
}

@Injectable({ providedIn: 'root' })
export class NotificationCampaignsApiService {
  private readonly api = inject(ApiClient);
  private readonly path = 'notification-campaigns';

  list(page: number) {
    return this.api.get<Paginated<NotificationCampaign>>(this.path, { params: { page } });
  }

  show(id: number) {
    return this.api.get<NotificationCampaign>(this.path + '/' + id);
  }

  preview(payload: SendNotificationPayload) {
    return this.api.post<NotificationCampaignPreview>(this.path + '/preview', payload);
  }

  test(payload: SendNotificationPayload) {
    return this.api.post(this.path + '/test', payload);
  }

  save(payload: SendNotificationPayload, key: string, id: number | null) {
    return id === null
      ? this.api.post<NotificationCampaign>(this.path, payload, {
          headers: { 'Idempotency-Key': key },
        })
      : this.api.put<NotificationCampaign>(this.path + '/' + id, payload);
  }

  schedule(id: number, scheduledAt: string) {
    return this.api.post<NotificationCampaign>(this.path + '/' + id + '/schedule', {
      scheduled_at: scheduledAt,
    });
  }

  send(id: number) {
    return this.api.post<NotificationCampaign>(this.path + '/' + id + '/send');
  }

  cancel(id: number) {
    return this.api.post<NotificationCampaign>(this.path + '/' + id + '/cancel');
  }
}
