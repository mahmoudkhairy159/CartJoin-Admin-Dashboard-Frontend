import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';

/**
 * Canonical confirmed-delete + status-flip behaviour shared by the list and
 * detail screens of simple CRUD resources. Replaces the per-feature
 * `create{X}Actions` factories, which were structurally identical.
 *
 * Resources with feature-specific confirm semantics (geo cascade counts,
 * coupon's custom dialog, currency/color/tag in-use handling on 5xx,
 * actor deactivate/restore flows) keep their own factories.
 */

/** The minimum a row must supply for a confirmed delete or a status flip. */
export interface ResourceActionTarget {
  id: number;
  /** Display label used in the confirm dialog; null renders as `#id`. */
  label: string | null;
  /** Present on toggle-capable rows; delete-only resources omit it. */
  is_active?: 0 | 1;
}

interface ResourceActionOutcome {
  /** Runs after the mutation succeeds — reload the list, or navigate away. */
  onSuccess: () => void;
  /**
   * Return `true` to suppress the generic error toast (e.g. a detail screen
   * turning a 404 into its not-found state).
   */
  onError?: (error: ApiError) => boolean | void;
}

interface ResourceMutations {
  destroy(id: number): Observable<unknown>;
  /** Omit for delete-only resources. */
  toggleActive?: (id: number) => Observable<unknown>;
  setActive?: (id: number, active: 0 | 1) => Observable<unknown>;
}

export interface ResourceActions<T extends ResourceActionTarget = ResourceActionTarget> {
  /** ID whose status flip is in flight (controls disable themselves); null when idle. */
  readonly togglingId: () => number | null;
  confirmDelete(target: T, outcome: ResourceActionOutcome): void;
  toggleActive(target: T, outcome: ResourceActionOutcome): void;
}

export interface ResourceActionConfig<T extends ResourceActionTarget> {
  i18nPrefix: string;
  mutations: ResourceMutations;
  /**
   * Interpolation params for `${prefix}.delete.prompt`. Defaults to
   * `{ name: label ?? '#id' }`; supply a hook when the prompt interpolates
   * other fields (e.g. `{{code}}`, `{{count}}`) or a different key.
   */
  deleteBodyParams?: (target: T) => Record<string, string | number>;
}

/**
 * i18n key contract (all keys must exist in the en/ar catalogues):
 * `${prefix}.delete.title` · `${prefix}.delete.prompt` · `${prefix}.actions.delete`
 * · `${prefix}.delete.success` · `${prefix}.toggle.success` (toggle resources only).
 *
 * `toggle-is-active` is PATCH and NOT idempotent — the server writes
 * `! is_active`, so a double click flips twice. The in-flight guard prevents
 * that, and every success refetches because the message-only response carries
 * no new state.
 *
 * Must be called from an injection context (a component field initializer).
 */
export function createResourceActions<T extends ResourceActionTarget = ResourceActionTarget>(
  config: ResourceActionConfig<T>,
): ResourceActions<T> {
  const { i18nPrefix, mutations } = config;
  const confirm = createConfirmAction();
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const togglingId = signal<number | null>(null);

  return {
    togglingId: togglingId.asReadonly(),

    confirmDelete(target, outcome) {
      const data: ConfirmDialogData = {
        title: `${i18nPrefix}.delete.title`,
        body: `${i18nPrefix}.delete.prompt`,
        bodyParams: config.deleteBodyParams
          ? // `T` narrows the config hook; the runtime target always satisfies it
            // because callers build it from the same row they typed `T` with.
            config.deleteBodyParams(target as T)
          : { name: target.label ?? `#${target.id}` },
        confirmLabel: `${i18nPrefix}.actions.delete`,
        destructive: true,
      };

      confirm.run(data, () => mutations.destroy(target.id), {
        success: `${i18nPrefix}.delete.success`,
        onSuccess: outcome.onSuccess,
        onError: outcome.onError,
      });
    },

    toggleActive(target, outcome) {
      const setActive = mutations.setActive?.bind(mutations);
      const request = setActive
        ? (id: number) => setActive(id, target.is_active === 1 ? 0 : 1)
        : mutations.toggleActive?.bind(mutations);
      if (togglingId() !== null || !request) {
        return;
      }

      togglingId.set(target.id);
      request(target.id)
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe({
          next: () => {
            togglingId.set(null);
            toast.success(`${i18nPrefix}.toggle.success`);
            outcome.onSuccess();
          },
          error: (error: ApiError) => {
            togglingId.set(null);
            if (outcome.onError?.(error) === true) {
              return;
            }
            toast.error(error.message);
          },
        });
    },
  };
}
