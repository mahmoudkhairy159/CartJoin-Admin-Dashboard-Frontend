import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ToastService } from '@core/notifications/toast.service';
import { SupportTicketVisibility } from '@domain/enums/support-ticket-visibility';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { TenantAdminsApiService } from '@features/tenant-admins/services/tenant-admins-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SupportTicketAttachmentsComponent } from './support-ticket-attachments.component';
import { SupportTicketComposerComponent } from './support-ticket-composer.component';
import { SupportTicketWorkflowComponent } from './support-ticket-workflow.component';

describe('SupportTicketWorkflowComponent attachment validation', () => {
  it('emits the selected attachment and disables downloads while the workflow refreshes', () => {
    TestBed.configureTestingModule({
      imports: [SupportTicketAttachmentsComponent],
      providers: [provideRouter([])],
    });
    const file = { id: 9, file_name: 'receipt.pdf', visibility: SupportTicketVisibility.INTERNAL };
    const fixture = TestBed.createComponent(SupportTicketAttachmentsComponent);
    fixture.componentRef.setInput('attachments', [file]);
    fixture.componentRef.setInput('locked', true);
    const download = vi.fn();
    fixture.componentInstance.downloadRequested.subscribe(download);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const button = host.querySelector('button')!;
    expect(button.textContent).toContain(file.file_name);
    button.click();
    expect(download).not.toHaveBeenCalled();
    fixture.componentRef.setInput('locked', false);
    fixture.detectChanges();
    button.click();
    expect(download).toHaveBeenCalledExactlyOnceWith(file);
  });

  it('preserves internal-note audience, draft input and file removal for resolved tickets', async () => {
    TestBed.configureTestingModule({
      imports: [SupportTicketComposerComponent],
      providers: [provideRouter([]), provideTranslateStub()],
    });
    const fixture = TestBed.createComponent(SupportTicketComposerComponent);
    const { componentRef, componentInstance } = fixture;
    componentRef.setInput('locked', false);
    componentRef.setInput('isOpen', false);
    componentRef.setInput('visibility', SupportTicketVisibility.INTERNAL);
    componentRef.setInput('draft', '');
    componentRef.setInput('accept', '.pdf');
    componentRef.setInput('files', [new File(['a'], 'note.pdf')]);
    const remove = vi.fn();
    const update = vi.fn();
    componentInstance.fileRemoved.subscribe(remove);
    componentInstance.draft.subscribe(update);
    fixture.detectChanges();
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('select')).toBeNull();
    const textarea = host.querySelector('textarea')!;
    const audience = textarea.getAttribute('aria-describedby');
    expect(host.querySelector('#' + audience)?.textContent).toContain(
      'supportTickets.workflow.noteAudience',
    );
    textarea.value = 'For staff only';
    textarea.dispatchEvent(new Event('input'));
    expect(update).toHaveBeenCalledWith('For staff only');
    host.querySelector<HTMLButtonElement>('.ticket-remove-file')!.click();
    expect(remove).toHaveBeenCalledExactlyOnceWith(0);
  });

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
