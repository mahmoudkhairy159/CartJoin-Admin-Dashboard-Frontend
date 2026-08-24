import { Signal, signal } from '@angular/core';
import { finalize } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { createTypeToConfirmAction } from '@shared/components/type-to-confirm-dialog/type-to-confirm-action';
import { VendorStatusLabels, vendorActiveLabels } from './pages/vendor-list/vendor-list-view';
import { VendorsApiService } from './services/vendors-api.service';

/** The fields both the list row and the detail record supply. */
export interface VendorActionTarget {
  id: number;
  name: string;
  is_active: 0 | 1;
}

export interface VendorActionOutcome {
  /** Runs after the mutation succeeds — reload the list, or navigate away. */
  onSuccess: () => void;
  /** Return `true` to suppress the error toast (detail 404 → not-found). */
  onError?: (error: ApiError) => boolean | void;
}

/**
 * The two confirmed mutations a vendor record exposes, shared by the list and
 * detail screens so the dialog copy, the in-flight guard and the toast keys
 * cannot drift apart between them.
 *
 * Must be called from an injection context (a component field initializer).
 */
export function createVendorActions(
  vendorsApi: VendorsApiService,
  i18n: I18nService,
): VendorActions {
  const confirm = createConfirmAction();
  const typeToConfirm = createTypeToConfirmAction();
  const activeLabels = translatedComputed<VendorStatusLabels>(() => vendorActiveLabels(i18n));
  const togglingId = signal<number | null>(null);

  /** The state the record lands in once the flip is applied. */
  const resultingStateLabel = (vendor: VendorActionTarget): string =>
    activeLabels()[vendor.is_active === 1 ? 0 : 1];

  return {
    activeLabels,
    togglingId: togglingId.asReadonly(),
    resultingStateLabel,

    /** Typed-name confirm (D-002): delete is irreversible and cascades unguarded. */
    confirmDelete(vendor, outcome) {
      typeToConfirm.run(
        {
          title: 'vendors.delete.title',
          prompt: 'vendors.delete.prompt',
          expectedValue: vendor.name,
          confirmLabel: 'vendors.actions.delete',
        },
        () => vendorsApi.destroy(vendor.id),
        {
          success: 'vendors.delete.success',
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
    confirmToggleActive(vendor, event, outcome) {
      event.preventDefault();
      if (togglingId() !== null) {
        return;
      }

      confirm.run(
        {
          title: 'vendors.statusActions.toggle.title',
          body: 'vendors.statusActions.toggle.body',
          bodyParams: { name: vendor.name, state: resultingStateLabel(vendor) },
          confirmLabel: 'vendors.actions.toggleActive',
        },
        () => {
          togglingId.set(vendor.id);
          return vendorsApi.toggleActive(vendor.id).pipe(finalize(() => togglingId.set(null)));
        },
        {
          success: 'vendors.statusActions.toggle.success',
          onSuccess: outcome.onSuccess,
          onError: outcome.onError,
        },
      );
    },
  };
}

export interface VendorActions {
  readonly activeLabels: Signal<VendorStatusLabels>;
  /** Id whose flip is in flight; the row/header switch stays disabled meanwhile. */
  readonly togglingId: Signal<number | null>;
  resultingStateLabel(vendor: VendorActionTarget): string;
  confirmDelete(vendor: VendorActionTarget, outcome: VendorActionOutcome): void;
  confirmToggleActive(
    vendor: VendorActionTarget,
    event: MouseEvent,
    outcome: VendorActionOutcome,
  ): void;
}
