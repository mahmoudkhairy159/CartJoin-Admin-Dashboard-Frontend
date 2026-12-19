import { DOCUMENT } from '@angular/common';
import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { EMPTY, finalize, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantLifecycleAction, TenantLifecycleState } from '@domain/models/tenant.model';
import { ActionReasonDialogComponent } from '@shared/components/action-reason-dialog/action-reason-dialog.component';
import { createTypeToConfirmAction } from '@shared/components/type-to-confirm-dialog/type-to-confirm-action';
import { TenantStatusLabels, tenantActiveLabels } from './pages/tenant-list/tenant-list-view';
import { TenantsApiService } from './services/tenants-api.service';

/** The fields both the list row and the detail record supply. */
interface TenantActionTarget {
  id: number;
  name: string;
  is_active: 0 | 1;
  lifecycle_state?: TenantLifecycleState;
}

interface TenantActionOutcome {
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
  const dialog = inject(MatDialog);
  const destroyRef = inject(DestroyRef);
  const toast = inject(ToastService);
  const document = inject(DOCUMENT);
  const typeToConfirm = createTypeToConfirmAction();
  const activeLabels = translatedComputed<TenantStatusLabels>(() => tenantActiveLabels(i18n));
  const togglingId = signal<number | null>(null);

  /** The state the record lands in once the flip is applied. */
  const resultingStateLabel = (tenant: TenantActionTarget): string =>
    activeLabels()[tenant.is_active === 1 ? 0 : 1];

  const onError = (error: ApiError, outcome: TenantActionOutcome) => {
    if (!outcome.onError?.(error)) toast.error(error.message || 'errors.generic');
  };

  const changeLifecycle = (
    tenant: TenantActionTarget,
    action: TenantLifecycleAction,
    outcome: TenantActionOutcome,
  ) => {
    if (togglingId() !== null) return;
    const opener = document.activeElement;
    let opened = false;
    togglingId.set(tenant.id);
    tenantsApi
      .lifecycle(tenant.id)
      .pipe(
        switchMap((state) => {
          const valid =
            state &&
            state.lifecycle_state !== 'archived' &&
            (action === 'archive' ||
              (action === 'suspend') === (state.lifecycle_state === 'active'));
          if (!valid || !state) {
            toast.error('tenants.lifecycle.stale');
            outcome.onSuccess();
            return EMPTY;
          }
          opened = true;
          return dialog
            .open<ActionReasonDialogComponent, unknown, string>(ActionReasonDialogComponent, {
              data: {
                title: `tenants.lifecycle.${action}`,
                description: `tenants.lifecycle.${action}Prompt`,
                name: tenant.name,
                reasonLabel: 'tenants.lifecycle.reason',
                destructive: action !== 'reactivate',
              },
              panelClass: 'app-dialog-panel',
            })
            .afterClosed()
            .pipe(
              switchMap((reason) =>
                typeof reason === 'string' && reason.trim()
                  ? tenantsApi.changeLifecycle(tenant.id, action, reason, state.lifecycle_version)
                  : EMPTY,
              ),
            );
        }),
        takeUntilDestroyed(destroyRef),
        finalize(() => {
          togglingId.set(null);
          if (opened && opener instanceof HTMLElement) {
            document.defaultView?.requestAnimationFrame(() => {
              if (opener.isConnected && document.activeElement === document.body) {
                opener.focus({ preventScroll: true });
              }
            });
          }
        }),
      )
      .subscribe({
        next: () => {
          toast.success('tenants.lifecycle.changed');
          outcome.onSuccess();
        },
        error: (error: ApiError) => onError(error, outcome),
      });
  };

  return {
    activeLabels,
    togglingId: togglingId.asReadonly(),
    resultingStateLabel,

    confirmDelete(tenant, outcome) {
      tenantsApi
        .deletionPreview(tenant.id)
        .pipe(
          tap((preview) => {
            if (!preview?.can_delete) {
              const active = preview?.blockers.includes('active_tenant');
              toast.error(
                active ? 'tenants.lifecycle.deleteActive' : 'tenants.lifecycle.deleteRetained',
              );
              return;
            }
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
          }),
          takeUntilDestroyed(destroyRef),
        )
        .subscribe({ error: (error: ApiError) => onError(error, outcome) });
    },

    confirmToggleActive(tenant, event, outcome) {
      event.preventDefault();
      changeLifecycle(tenant, tenant.is_active === 1 ? 'suspend' : 'reactivate', outcome);
    },
    confirmArchive: (tenant, outcome) => changeLifecycle(tenant, 'archive', outcome),
  };
}

export interface TenantActions {
  readonly activeLabels: Signal<TenantStatusLabels>;
  /** Id whose flip is in flight; the row/header switch stays disabled meanwhile. */
  readonly togglingId: Signal<number | null>;
  resultingStateLabel(tenant: TenantActionTarget): string;
  confirmDelete(tenant: TenantActionTarget, outcome: TenantActionOutcome): void;
  confirmArchive(tenant: TenantActionTarget, outcome: TenantActionOutcome): void;
  confirmToggleActive(
    tenant: TenantActionTarget,
    event: MouseEvent,
    outcome: TenantActionOutcome,
  ): void;
}
