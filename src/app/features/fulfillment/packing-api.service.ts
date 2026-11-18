import { Injectable, inject } from '@angular/core';
import { ApiClient } from '@core/api/api-client.service';
import { PackingEvent, PackingState } from './packing.model';

/** Platform oversight exposes reads only; packing commands belong to the store/vendor. */
@Injectable({ providedIn: 'root' })
export class PackingApiService {
  private readonly api = inject(ApiClient);
  show(order: number) {
    return this.api.get<PackingState>(`shipping/orders/${order}/packing`);
  }
  events(order: number, before: number) {
    return this.api.get<{ items: PackingEvent[]; next_before_id: number | null }>(
      `shipping/orders/${order}/packing/events`,
      { params: { before_id: before } },
    );
  }
}
