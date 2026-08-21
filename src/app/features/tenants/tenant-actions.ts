import { Signal, signal } from '@angular/core';
import { finalize } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { createTypeToConfirmAction } from '@shared/components/type-to-confirm-dialog/type-to-confirm-action';
import { TenantStatusLabels, tenantActiveLabels } from './pages/tenant-list/tenant-list-view';
import { TenantsApiService } from './services/tenants-api.service';

/** The fields both the list row and the detail record supply. */
export interface TenantActionTarget {
  id: number;
  name: string;
  is_active: 0 | 1;
}

export interface TenantActionOutcome {
  /** Runs after the mutation succeeds — reload the list, or navigate away. */
  onSuccess: () => void;
  /** Return `true` to suppress the error toast (detail 404 → not-found). */
  onError?: (error: ApiError) => boolean | void;
}

/**
 * The two confirmed mutations a tenant record exposes, shared by the list and
 * detail screens so the dialog copy, the in-flight guard and the toast keys
 * cannot drift apart between them.
 *
 * Must be called from an injection context (a component field initializer).
 */
export function createTenantActions(
  tenantsApi: TenantsApiService,
  i18n: I18nService,
): TenantActions {
  const confirm = createConfirmAction();
  const typeToConfirm = createTypeToConfirmAction();
  const activeLabels = translatedComputed<TenantStatusLabels>(() => tenantActiveLabels(i18n));
  const togglingId = signal<number | null>(null);

  /** The state the record lands in once the flip is applied. */
  const resultingStateLabel = (tenant: TenantActionTarget): string =>
    activeLabels()[tenant.is_active === 1 ? 0 : 1];

  return {
    activeLabels,
    togglingId: togglingId.asReadonly(),
    resultingStateLabel,

    /** Typed-name confirm (D-002): delete is irreversible and cascades unguarded. */
    confirmDelete(tenant, outcome) {
      typeToConfirm.run(
        {
          title: 'tenants.delete.title',
          prompt: 'tenants.delete.prompt',
          expectedValue: tenant.name,
          confirmLabel: 'tenants.actions.delete',
        },
        () => tenantsApi.destroy(tenant.id),
        {
          success: 'tenants.delete.success',
          onSuccess: outcome.onSuccess,
          onError: outcome.onError,
        },
      );
    },

    /**
     * `toggle-is-active` flips whatever the server currently holds (PUT, not
     * idempotent) — confirm first, never render optimistically, and keep the
     * control disabled until it resolves (FR-031–FR-034).
     */
    confirmToggleActive(tenant, event, outcome) {
      event.preventDefault();
      if (togglingId() !== null) {
        return;
      }

      confirm.run(
        {
          title: 'tenants.statusActions.toggle.title',
          body: 'tenants.statusActions.toggle.body',
          bodyParams: { name: tenant.name, state: resultingStateLabel(tenant) },
          confirmLabel: 'tenants.actions.toggleActive',
        },
        () => {
          togglingId.set(tenant.id);
          return tenantsApi
            .toggleActive(tenant.id)
            .pipe(finalize(() => togglingId.set(null)));
        },
        {
          success: 'tenants.statusActions.toggle.success',
          onSuccess: outcome.onSuccess,
          onError: outcome.onError,
        },
      );
    },
  };
}

export interface TenantActions {
  readonly activeLabels: Signal<TenantStatusLabels>;
  /** Id whose flip is in flight; the row/header switch stays disabled meanwhile. */
  readonly togglingId: Signal<number | null>;
  resultingStateLabel(tenant: TenantActionTarget): string;
  confirmDelete(tenant: TenantActionTarget, outcome: TenantActionOutcome): void;
  confirmToggleActive(
    tenant: TenantActionTarget,
    event: MouseEvent,
    outcome: TenantActionOutcome,
  ): void;
}
