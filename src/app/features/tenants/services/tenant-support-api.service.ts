import { Injectable, inject } from '@angular/core';

import { ApiClient } from '@core/api/api-client.service';
import { TenantLifecycleState } from '@domain/models/tenant.model';

export interface TenantSupportSession {
  id: string;
  tenant_id: number;
  reason: string;
  expires_at: string;
}

export interface TenantSupportSnapshot {
  session: TenantSupportSession;
  tenant: {
    id: number;
    name: string;
    code: string | null;
    lifecycle_state: TenantLifecycleState;
    launch_required: boolean;
    launched_at: string | null;
  };
  counts: { branches: number; active_branches: number; staff: number; active_staff: number };
}

@Injectable({ providedIn: 'root' })
export class TenantSupportApiService {
  private readonly api = inject(ApiClient);

  open(tenantId: number, reason: string) {
    return this.api.post<TenantSupportSession>(`tenants/${tenantId}/support-sessions`, { reason });
  }

  view(tenantId: number, sessionId: string) {
    return this.api.get<TenantSupportSnapshot>(`tenants/${tenantId}/support-sessions/${sessionId}`);
  }

  revoke(tenantId: number, sessionId: string) {
    return this.api.delete<void>(`tenants/${tenantId}/support-sessions/${sessionId}`);
  }
}
