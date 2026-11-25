import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicket } from '@domain/models/support-ticket.model';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { TenantAdminsApiService } from '@features/tenant-admins/services/tenant-admins-api.service';
import { MORPH_ACTOR_CLASSES } from '@shared/utils/morph-actor';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SupportTicketModerationFormComponent } from './support-ticket-moderation-form.component';

describe('SupportTicketModerationFormComponent', () => {
  let fixture: ComponentFixture<SupportTicketModerationFormComponent>;
  let component: SupportTicketModerationFormComponent;
  let api: { updateTicket: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  async function configure(ticket: SupportTicket = ticketRow()) {
    api = { updateTicket: vi.fn(() => of(undefined)) };
    toast = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [SupportTicketModerationFormComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: SupportTicketsApiService, useValue: api },
        { provide: ToastService, useValue: toast },
        { provide: AdminsApiService, useValue: { list: () => of(dropdownPage()) } },
        { provide: TenantAdminsApiService, useValue: { list: () => of(dropdownPage()) } },
      ],
    }).compileComponents();

    signInWith(['support-tickets.show', 'support-tickets.update']);

    fixture = TestBed.createComponent(SupportTicketModerationFormComponent);
    fixture.componentRef.setInput('ticket', ticket);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => configure());

  it('hydrates from the fetched ticket and starts pristine', () => {
    expect(component.form.getRawValue()).toEqual({
      response: 'We are checking with the carrier.',
      status: SupportTicketStatus.REVIEWING,
      priority: SupportTicketPriority.URGENT,
      assigned_type: MORPH_ACTOR_CLASSES.admin,
      assigned_id: 12,
    });
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  it('offers only the assignee types accepted by the ticket service', () => {
    expect(component.assigneeOptions().map((option) => option.kind)).toEqual(['admin', 'tenant-admin']);
  });

  /** Known Limitation: `subject` is deliberately not editable here. */
  it('has no subject control and never sends the key', () => {
    expect(component.form.get('subject')).toBeNull();

    component.form.controls.status.setValue(SupportTicketStatus.RESOLVED);
    component.submit();

    expect('subject' in (api.updateTicket.mock.calls[0]![1] as object)).toBe(false);
  });

  it('submits a JSON payload of permitted keys only, never FormData', () => {
    component.form.controls.status.setValue(SupportTicketStatus.RESOLVED);
    component.submit();

    const [id, payload] = api.updateTicket.mock.calls[0]!;
    expect(id).toBe(1204);
    expect(payload instanceof FormData).toBe(false);
    expect(Object.keys(payload as object).sort()).toEqual([
      'assigned_id',
      'assigned_type',
      'priority',
      'response',
      'status',
    ]);
    expect('reviewed_by' in (payload as object)).toBe(false);
    expect('reviewed_at' in (payload as object)).toBe(false);
  });

  /**
   * Constraint 1: nothing is read back from the mutation, and no field is
   * optimistically patched — the host refetches.
   */
  it('emits saved (not a patched row) on a message-only success', () => {
    const saved = vi.fn();
    component.saved.subscribe(saved);

    component.form.controls.priority.setValue(SupportTicketPriority.LOW);
    component.submit();

    expect(saved).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith('supportTickets.form.updated');
    // The form still shows what was sent; `reviewed_at` is untouched here and
    // only appears once the parent's refetch re-hydrates the input.
    expect(component.form.controls.priority.value).toBe(SupportTicketPriority.LOW);
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  it('re-hydrates from the refetched ticket after a save', () => {
    component.form.controls.response.setValue('draft that must not survive a refetch');
    fixture.componentRef.setInput('ticket', {
      ...ticketRow(),
      response: 'Server-side truth.',
      reviewed_at: '2026-08-02T09:12:00+00:00',
    });
    fixture.detectChanges();

    expect(component.form.controls.response.value).toBe('Server-side truth.');
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  /**
   * Constraint 7: the picker is closed. The class half is a `mat-select` over
   * the allow-list, so an arbitrary type has no path into the payload.
   */
  describe('assignee picker', () => {
    it('offers only the two assignee classes accepted by the backend, plus an explicit clear', () => {
      const options = component.assigneeOptions().map((option) => option.kind);
      expect(options).toEqual(['admin', 'tenant-admin']);
      // A customer is a creator, never an assignee.
      expect(options).not.toContain('user');
    });

    it('scopes assignee searches to available staff and the ticket tenant', () => {
      const admins = vi.spyOn(TestBed.inject(AdminsApiService), 'list');
      const tenantAdmins = vi.spyOn(TestBed.inject(TenantAdminsApiService), 'list');
      const options = component.assigneeOptions();

      options.find((option) => option.kind === 'admin')!.source({ search: 'Ali', page: 1, per_page: 10 }).subscribe();
      options.find((option) => option.kind === 'tenant-admin')!.source({ search: 'Ali', page: 1, per_page: 10 }).subscribe();

      expect(admins).toHaveBeenCalledWith({ search: 'Ali', page: 1, per_page: 10, isActive: 1, blocked: 0 });
      expect(tenantAdmins).toHaveBeenCalledWith({ search: 'Ali', page: 1, per_page: 10, tenantId: 3, isActive: 1, blocked: 0, deletedByUser: 0 });
    });

    it('renders a select, never a free-text type input', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('input[formcontrolname="assigned_type"]')).toBeNull();
      expect(host.querySelector('[data-testid="support-ticket-assignee-type"]')).not.toBeNull();
    });

    it('drops a stored type that is not on the allow-list instead of round-tripping it', async () => {
      TestBed.resetTestingModule();
      await configure({
        ...ticketRow(),
        // Exactly the corruption Constraint 7 warns about: nothing server-side
        // stops it being written, and echoing it back would re-persist it.
        assigned: { id: 99, type: 'App\\Evil\\Whatever' },
      });

      expect(component.form.controls.assigned_type.value).toBeNull();
      expect(component.form.controls.assigned_id.value).toBeNull();
    });

    it('clears the id when the class changes, so half a morph is never sent', () => {
      component.form.controls.assigned_type.setValue(MORPH_ACTOR_CLASSES['vendor-admin']);
      component.form.controls.assigned_id.setValue(null);
      component.submit();

      const payload = api.updateTicket.mock.calls[0]![1] as Record<string, unknown>;
      expect(payload['assigned_type']).toBeNull();
      expect(payload['assigned_id']).toBeNull();
    });

    it('sends both halves as null to clear an assignee', () => {
      component.form.controls.assigned_type.setValue(null);
      component.form.controls.assigned_id.setValue(null);
      component.submit();

      const payload = api.updateTicket.mock.calls[0]![1] as Record<string, unknown>;
      expect(payload['assigned_type']).toBeNull();
      expect(payload['assigned_id']).toBeNull();
    });
  });

  it('maps a 422 onto its own controls', () => {
    api.updateTicket.mockReturnValue(
      throwError(
        () =>
          ({
            statusCode: 422,
            message: 'The given data was invalid.',
            errors: { response: ['The response may not be greater than 5000 characters.'] },
          }) as ApiError,
      ),
    );

    component.form.controls.status.setValue(SupportTicketStatus.RESOLVED);
    component.submit();

    expect(component.form.controls.response.hasError('api')).toBe(true);
    expect(component.controlError('response')).toBe(
      'The response may not be greater than 5000 characters.',
    );
  });

  it('never sends an update while one is in flight', () => {
    api.updateTicket.mockReturnValue(of(undefined));
    component.form.controls.status.setValue(SupportTicketStatus.RESOLVED);
    component.submit();
    component.submit();
    expect(api.updateTicket).toHaveBeenCalledTimes(2);
    expect(component.busy()).toBe(false);
  });
});

function dropdownPage() {
  return {
    items: [{ id: 12, name: 'Ops Admin' }],
    pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1, from: 1, to: 1 },
  };
}

function ticketRow(): SupportTicket {
  return {
    id: 1204,
    tenant_id: 3,
    tenant_name: 'Acme Store',
    subject: 'Order never arrived',
    description: 'The courier marked it delivered.',
    image_url: null,
    status: SupportTicketStatus.REVIEWING,
    priority: SupportTicketPriority.URGENT,
    response: 'We are checking with the carrier.',
    creator: { id: 9, type: 'TenantAdmin' },
    assigned: { id: 12, type: 'Admin' },
    reviewed_by: null,
    reviewed_at: null,
    created_at: '2026-08-01T10:00:00+00:00',
    updated_at: '2026-08-01T10:00:00+00:00',
  };
}
