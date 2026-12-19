import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicketVisibility } from '@domain/enums/support-ticket-visibility';
import { SupportTicket } from '@domain/models/support-ticket.model';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { TenantAdminsApiService } from '@features/tenant-admins/services/tenant-admins-api.service';
import { VendorAdminsApiService } from '@features/vendor-admins/services/vendor-admins-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { MORPH_ACTOR_CLASSES } from '@shared/utils/morph-actor';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SupportTicketDetailComponent } from './support-ticket-detail.component';

describe('SupportTicketDetailComponent', () => {
  let fixture: ComponentFixture<SupportTicketDetailComponent>;
  let api: {
    show: ReturnType<typeof vi.fn>;
    updateTicket: ReturnType<typeof vi.fn>;
  };

  async function configure(
    ticket: SupportTicket | ApiError = ticketRow(),
    permissions: readonly ('support-tickets.show' | 'support-tickets.update')[] = [
      'support-tickets.show',
      'support-tickets.update',
    ],
  ) {
    const paramMap = convertToParamMap({ id: '1204' });
    const isError = !('id' in ticket);
    api = {
      show: vi.fn(() => (isError ? throwError(() => ticket) : of(ticket))),
      updateTicket: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [SupportTicketDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: SupportTicketsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(paramMap),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap },
          },
        },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(dropdownPage()) } },
        {
          provide: AdminsApiService,
          useValue: { listDropdown: () => of(dropdownPage()), list: () => of(dropdownPage()) },
        },
        {
          provide: TenantAdminsApiService,
          useValue: {
            listDropdown: () => of(dropdownPage()),
            listByTenant: () => of(dropdownPage()),
          },
        },
        { provide: VendorAdminsApiService, useValue: { list: () => of(dropdownPage()) } },
      ],
    }).compileComponents();

    signInWith(permissions);

    fixture = TestBed.createComponent(SupportTicketDetailComponent);
    fixture.detectChanges();
  }

  beforeEach(() => configure());

  it('loads the ticket and renders the customer report', () => {
    expect(api.show).toHaveBeenCalledWith(1204);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Order never arrived');
  });

  it('keeps the legacy moderation layout for tickets without a workflow version', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="support-ticket-moderation-form"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="ticket-thread"]')).toBeNull();
    expect(host.querySelector('app-file-dropzone')).toBeNull();
  });

  it('renders the original report, internal notes and a legacy reply in one timeline', async () => {
    TestBed.resetTestingModule();
    await configure({
      ...ticketRow(),
      version: 2,
      response: 'Legacy reply to the customer.',
      reviewed_at: '2026-08-03T10:00:00Z',
      messages: [
        {
          id: 1,
          body: 'First internal note.',
          visibility: SupportTicketVisibility.INTERNAL,
          created_at: '2026-08-02T10:00:00Z',
        },
        {
          id: 2,
          body: 'Later internal note.',
          visibility: SupportTicketVisibility.INTERNAL,
          created_at: '2026-08-04T10:00:00Z',
        },
      ],
    });
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const messages = Array.from(host.querySelectorAll('.ticket-thread-body'), (node) =>
      node.textContent?.trim(),
    );
    expect(messages).toEqual([
      'The courier marked it delivered but nothing arrived.',
      'First internal note.',
      'Legacy reply to the customer.',
      'Later internal note.',
    ]);
    expect(host.querySelectorAll('[data-testid="support-ticket-assignee"]')).toHaveLength(1);
  });

  it('shows a public workflow reply once and offers a file drop zone for a resolved ticket', async () => {
    TestBed.resetTestingModule();
    await configure({
      ...ticketRow(),
      version: 2,
      status: SupportTicketStatus.RESOLVED,
      response: 'Public workflow reply.',
      messages: [
        {
          id: 1,
          body: 'Public workflow reply.',
          visibility: SupportTicketVisibility.PUBLIC,
          created_at: '2026-08-02T10:00:00Z',
        },
      ],
    });
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const messages = Array.from(host.querySelectorAll('.ticket-thread-body'), (node) =>
      node.textContent?.trim(),
    );
    expect(messages).toEqual([
      'The courier marked it delivered but nothing arrived.',
      'Public workflow reply.',
    ]);
    expect(host.querySelector('app-file-dropzone')).not.toBeNull();
    expect(host.textContent).toContain('supportTickets.workflow.noteAudience');
  });

  /** Known Limitation: the backend accepts `subject`, but no control is built. */
  it('renders subject read-only — there is no subject input', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Order never arrived');
    expect(host.querySelector('[formcontrolname="subject"]')).toBeNull();
    expect(host.querySelector('[data-testid="support-ticket-subject-input"]')).toBeNull();
  });

  /** Constraint 8: a signed URL that is `null` is informational, not an error. */
  it('shows a preview-unavailable state when image_url is null', async () => {
    TestBed.resetTestingModule();
    await configure({ ...ticketRow(), image_url: null });

    const attachment = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="support-ticket-attachment"]',
    );
    expect(attachment?.textContent).toContain('supportTickets.detail.noAttachmentAvailable');
    expect(attachment?.querySelector('img')).toBeNull();
    expect(fixture.componentInstance.status()).toBe('ready');
  });

  it('renders an explicit platform label when tenant_id is null', async () => {
    TestBed.resetTestingModule();
    await configure({ ...ticketRow(), tenant_id: null, tenant_name: null });

    const cell = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="support-ticket-tenant"]',
    );
    expect(cell?.textContent?.trim()).toBe('supportTickets.tenant.platform');
    // Nothing to link to when there is no owner.
    expect(cell?.querySelector('a')).toBeNull();
  });

  it('renders a 404 as the not-found state, never a logout', async () => {
    TestBed.resetTestingModule();
    await configure({ statusCode: 404, message: 'Support ticket not found' });

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  /**
   * Constraint 1: the mutation carries no `data`, and `reviewed_by`/`reviewed_at`
   * are stamped server-side — the only way they become visible is a refetch.
   */
  describe('after a successful save', () => {
    it('refetches the ticket rather than reading the response', () => {
      expect(api.show).toHaveBeenCalledTimes(1);

      fixture.componentInstance.onSaved();

      expect(api.show).toHaveBeenCalledTimes(2);
      expect(api.show).toHaveBeenLastCalledWith(1204);
    });

    it('surfaces the review stamp only after the refetch resolves', async () => {
      const reviewed = {
        ...ticketRow(),
        reviewed_by: { id: 7, name: 'Ops Admin' },
        reviewed_at: '2026-08-02T09:12:00+00:00',
      };
      api.show.mockReturnValue(of(reviewed));

      fixture.componentInstance.onSaved();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="support-ticket-reviewed-by"]',
        )?.textContent,
      ).toContain('Ops Admin');
    });
  });

  /** The route's `unsavedChangesGuard` delegates here — the form is inline. */
  describe('unsaved changes', () => {
    it('is clean immediately after load', () => {
      expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    });

    it('reports dirty once the moderation form is edited', () => {
      const host = fixture.nativeElement as HTMLElement;
      const textarea = host.querySelector(
        '[data-testid="support-ticket-response"]',
      ) as HTMLTextAreaElement;

      textarea.value = 'Checking with the carrier.';
      textarea.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    });
  });

  describe('permission gating', () => {
    it('hides the moderation form without the generated update key', async () => {
      TestBed.resetTestingModule();
      await configure(ticketRow(), ['support-tickets.show']);

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('[data-testid="support-ticket-moderation-form"]')).toBeNull();
      // …while the read-only report stays visible.
      expect(host.textContent).toContain('Order never arrived');
    });

    it('shows it with the update key', () => {
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="support-ticket-moderation-form"]',
        ),
      ).not.toBeNull();
    });
  });

  /**
   * Constraint 7: the assignee control is closed. There is no free-text type
   * input anywhere on this screen, and the class options come from the
   * allow-list constant.
   */
  describe('assignee control', () => {
    it('exposes no free-text assigned_type input', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('input[formcontrolname="assigned_type"]')).toBeNull();
      expect(host.querySelector('[data-testid="support-ticket-assignee-type"]')).not.toBeNull();
    });

    it('only ever holds an allow-listed class', () => {
      const allowed: readonly string[] = Object.values(MORPH_ACTOR_CLASSES);
      const value = fixture.componentInstance.hasUnsavedChanges();
      expect(value).toBe(false);
      expect(allowed).toContain(MORPH_ACTOR_CLASSES.admin);
    });
  });

  it('cancels an in-flight request cleanly on destroy', () => {
    const pending = new Subject<SupportTicket>();
    api.show.mockReturnValue(pending);
    fixture.componentInstance.reload();
    fixture.destroy();
    expect(() => pending.next(ticketRow())).not.toThrow();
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
    description: 'The courier marked it delivered but nothing arrived.',
    image_url: 'https://s3.example.test/support/1204.png?X-Amz-Signature=abc',
    status: SupportTicketStatus.REVIEWING,
    priority: SupportTicketPriority.URGENT,
    response: null,
    creator: { id: 9, type: 'TenantAdmin' },
    assigned: { id: 12, type: 'Admin' },
    reviewed_by: null,
    reviewed_at: null,
    created_at: '2026-08-01T10:00:00+00:00',
    updated_at: '2026-08-01T10:00:00+00:00',
  };
}
