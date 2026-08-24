import { ApiError } from '@core/models/api-error.model';
import { createConfirmAction } from '@shared/components/confirm-dialog/confirm-action';
import { VendorAdminsApiService } from './services/vendor-admins-api.service';

export interface VendorAdminActionTarget {
  id: number;
  name: string;
}

export interface VendorAdminActionOutcome {
  onSuccess: () => void;
  onError?: (error: ApiError) => boolean | void;
}

/** Shared lifecycle/delete confirmations for list and detail surfaces. */
export function createVendorAdminActions(adminsApi: VendorAdminsApiService) {
  const confirm = createConfirmAction();

  return {
    confirmActivate(admin: VendorAdminActionTarget, outcome: VendorAdminActionOutcome): void {
      confirm.run(
        {
          title: 'vendorAdmins.lifecycle.activateTitle',
          body: 'vendorAdmins.lifecycle.activatePrompt',
          bodyParams: { name: admin.name },
          confirmLabel: 'vendorAdmins.actions.activate',
        },
        () => adminsApi.toggleActive(admin.id),
        { success: 'vendorAdmins.lifecycle.activateSuccess', ...outcome },
      );
    },
    confirmDeactivate(admin: VendorAdminActionTarget, outcome: VendorAdminActionOutcome): void {
      confirm.run(
        {
          title: 'vendorAdmins.lifecycle.deactivateTitle',
          body: 'vendorAdmins.lifecycle.deactivatePrompt',
          bodyParams: { name: admin.name },
          confirmLabel: 'vendorAdmins.actions.deactivate',
          destructive: true,
        },
        () => adminsApi.toggleActive(admin.id),
        { success: 'vendorAdmins.lifecycle.deactivateSuccess', ...outcome },
      );
    },
    confirmRestore(admin: VendorAdminActionTarget, outcome: VendorAdminActionOutcome): void {
      confirm.run(
        {
          title: 'vendorAdmins.lifecycle.restoreTitle',
          body: 'vendorAdmins.lifecycle.restorePrompt',
          bodyParams: { name: admin.name },
          confirmLabel: 'vendorAdmins.actions.restore',
        },
        () => adminsApi.restoreAccount(admin.id),
        { success: 'vendorAdmins.lifecycle.restoreSuccess', ...outcome },
      );
    },
    confirmDelete(admin: VendorAdminActionTarget, outcome: VendorAdminActionOutcome): void {
      confirm.run(
        {
          title: 'vendorAdmins.delete.title',
          body: 'vendorAdmins.delete.prompt',
          bodyParams: { name: admin.name },
          confirmLabel: 'vendorAdmins.actions.delete',
          destructive: true,
        },
        () => adminsApi.destroy(admin.id),
        { success: 'vendorAdmins.delete.success', ...outcome },
      );
    },
  };
}
