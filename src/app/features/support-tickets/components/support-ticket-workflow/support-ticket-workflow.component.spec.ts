import { TestBed } from '@angular/core/testing';

import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { TenantAdminsApiService } from '@features/tenant-admins/services/tenant-admins-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SupportTicketWorkflowComponent } from './support-ticket-workflow.component';

describe('SupportTicketWorkflowComponent attachment validation', () => {
  it('keeps supported suffixes selectable when the browser reports a MIME alias', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AdminsApiService, useValue: {} },
        { provide: I18nService, useValue: {} },
        { provide: SessionStore, useValue: {} },
        { provide: SupportTicketsApiService, useValue: {} },
        { provide: TenantAdminsApiService, useValue: {} },
        { provide: TenantsApiService, useValue: {} },
        { provide: ToastService, useValue: {} },
      ],
    });
    const component = TestBed.runInInjectionContext(() => new SupportTicketWorkflowComponent());
    const receipt = new File(['receipt'], 'receipt.PDF', { type: 'application/x-pdf' });
    const unsupported = new File(['attachment'], 'attachment.doc', { type: 'application/pdf' });

    component.attach([receipt]);
    expect(component.files()).toEqual([receipt]);
    expect(component.attachmentError()).toBeNull();

    component.attach([unsupported]);
    expect(component.files()).toEqual([receipt]);
    expect(component.attachmentError()).toBe('supportTickets.workflow.fileTypeInvalid');
  });
});
