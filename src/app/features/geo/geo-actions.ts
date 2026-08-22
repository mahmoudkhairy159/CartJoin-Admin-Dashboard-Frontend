import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, of } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { GeoLevel } from '@domain/models/geo.model';
import { ConfirmDialogData } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { GeoChildCounts, GeoLookupService } from './services/geo-lookup.service';

/** The minimum a row must supply for a delete or a status flip. */
export interface GeoActionTarget {
  id: number;
  name: string;
  is_active: 0 | 1;
}

export interface GeoActionOutcome {
  /** Runs after the mutation succeeds — reload the list, or navigate away. */
  onSuccess: () => void;
  /** Return `true` to suppress the error toast (detail 404 → not-found). */
  onError?: (error: ApiError) => boolean | void;
}

/** The two mutating calls a geo level exposes; satisfied by every geo API service. */
export interface GeoMutations {
  destroy(id: number): Observable<unknown>;
  toggleActive(id: number): Observable<unknown>;
}

export interface GeoActions {
  /** True while a status flip is in flight, so the control can disable itself. */
  readonly togglingId: () => number | null;
  confirmDelete(target: GeoActionTarget, outcome: GeoActionOutcome): void;
  toggleActive(target: GeoActionTarget, outcome: GeoActionOutcome): void;
}

/**
 * The confirmed delete and the status flip both geo list and detail screens
 * use, so the dialog copy, the cache invalidation and the toast keys cannot
 * drift apart between the two.
 *
 * Two things here are specific to this feature and are the reason it is not
 * just `createConfirmAction` inline:
 *
 * 1. **Deleting a country or a state cascades in the database.**
 *    `states.country_id` and `cities.{state_id,country_id}` are all
 *    `onDelete('cascade')`, so one confirmed click can remove hundreds of rows
 *    with a message-only 200 and no warning from the API. The dialog therefore
 *    names the cascade, and where the counts can be fetched it names those too.
 *    The counts are best-effort — there is no impact-preview endpoint — so a
 *    failed count degrades to the warning without numbers rather than blocking
 *    a legitimate deletion.
 * 2. **The status control is a real server-side flip and is not idempotent.**
 *    The repository writes `! $row->is_active`; the client cannot request a
 *    target state, and a double click flips twice. The action exposes
 *    {@link GeoActions.togglingId} so the control disables while in flight, and
 *    the caller refetches afterwards — the response carries no new status.
 *
 * Must be called from an injection context (a component field initializer).
 */
export function createGeoActions(level: GeoLevel, api: GeoMutations): GeoActions {
  const confirm = createConfirmAction();
  const lookup = inject(GeoLookupService);
  const toast = inject(ToastService);
  const destroyRef = inject(DestroyRef);
  const togglingId = signal<number | null>(null);

  const runDelete = (target: GeoActionTarget, outcome: GeoActionOutcome, data: ConfirmDialogData) =>
    confirm.run(data, () => api.destroy(target.id), {
      success: `geo.${level}.delete.success`,
      onSuccess: () => {
        // A country delete really does remove its states and cities, so every
        // cached child feed is now offering options that no longer exist.
        lookup.invalidate(level);
        outcome.onSuccess();
      },
      onError: outcome.onError,
    });

  return {
    togglingId: () => togglingId(),

    confirmDelete(target, outcome) {
      const base: ConfirmDialogData = {
        title: `geo.${level}.delete.title`,
        body: `geo.${level}.delete.prompt`,
        bodyParams: { name: target.name },
        confirmLabel: 'geo.actions.delete',
        destructive: true,
      };

      if (level === 'city') {
        runDelete(target, outcome, base);
        return;
      }

      childCounts(lookup, level, target.id)
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe((counts) => {
          runDelete(target, outcome, {
            ...base,
            body: counts
              ? `geo.${level}.delete.promptWithCounts`
              : `geo.${level}.delete.promptCascade`,
            bodyParams: { name: target.name, ...(counts ?? {}) },
          });
        });
    },

    toggleActive(target, outcome) {
      if (togglingId() !== null) {
        return;
      }

      togglingId.set(target.id);
      api
        .toggleActive(target.id)
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe({
          next: () => {
            togglingId.set(null);
            lookup.invalidate(level);
            toast.success(`geo.${level}.toggle.success`);
            // The response is message-only and carries no new status, so the
            // caller refetches rather than flipping the row optimistically.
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

function childCounts(
  lookup: GeoLookupService,
  level: GeoLevel,
  id: number,
): Observable<GeoChildCounts | null> {
  return level === 'city' ? of(null) : lookup.childCounts(level, id);
}
