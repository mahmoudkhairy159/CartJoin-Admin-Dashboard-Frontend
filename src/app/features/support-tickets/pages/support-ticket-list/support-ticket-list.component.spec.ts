import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicket } from '@domain/models/support-ticket.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { MORPH_ACTOR_CLASSES } from '@shared/utils/morph-actor';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SupportTicketsApiService } from '../../services/support-tickets-api.service';
import { SupportTicketListComponent } from './support-ticket-list.component';

describe('SupportTicketListComponent', () => {
  let fixture: ComponentFixture<SupportTicketListComponent>;
  let api: { listRecords: ReturnType<typeof vi.fn>; exportFile: ReturnType<typeof vi.fn> };

  async function configure(rows: readonly SupportTicket[] = [tenantTicket()]) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = {
      listRecords: vi.fn(() => of(page(rows))),
      exportFile: vi.fn(() => of(new Blob())),
    };

    await TestBed.configureTestingModule({
      imports: [SupportTicketListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: SupportTicketsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdownPage([{ id: 3, name: 'Acme Store' }])) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SupportTicketListComponent);
    fixture.detectChanges();
  }

  beforeEach(() => configure());

  it('round-trips the URL query through the list request', async () => {
    await fixture.whenStable();
    expect(api.listRecords).toHaveBeenCalled();
    expect(api.listRecords.mock.calls[0]![0].page).toBe(1);
  });

  it('declares the server default page size of 10', () => {
    expect(fixture.componentInstance.defaultPageSize).toBe(10);
    expect(fixture.componentInstance.pageSizeOptions).toEqual([10, 25, 50]);
  });

  /**
   * Constraint 3: `status` and `priority` are filterable but NOT sortable.
   * `indexSortableColumns()` is not overridden, so the backend accepts only
   * `id`/`created_at`/`updated_at` and silently ignores anything else.
   */
  describe('sorting', () => {
    it('offers sort on id, created_at and updated_at only', () => {
      expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
    });

    /**
     * `data-table` always renders a `mat-sort-header` and disables the ones the
     * server will not honour, so "no sort affordance" is asserted as a disabled
     * header — not as an absent element.
     */
    it('renders no usable sort control on the status or priority headers', () => {
      expect(headerIsSortable('supportTickets.columns.status')).toBe(false);
      expect(headerIsSortable('supportTickets.columns.priority')).toBe(false);
      // …while the columns the backend does accept stay sortable.
      expect(headerIsSortable('supportTickets.columns.createdAt')).toBe(true);
      expect(headerIsSortable('table.columns.id')).toBe(true);
    });

    function headerIsSortable(headerText: string): boolean {
      const header = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('th')).find(
        (cell) => cell.textContent?.trim() === headerText,
      );

      expect(header).toBeDefined();
      return !header!.classList.contains('mat-sort-header-disabled');
    }
  });

  /**
   * Constraint 2: `tenant_id` is a nullable FK and the model is not
   * tenant-scoped, so "no tenant" is a real state that must read as one.
   */
  describe('owning tenant column', () => {
    it('renders the tenant name for an owned ticket', () => {
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Acme Store');
    });

    it('renders an explicit platform placeholder for a null tenant_id, never a blank cell', async () => {
      TestBed.resetTestingModule();
      await configure([platformTicket()]);

      const cell = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="support-ticket-tenant-cell"]',
      );
      expect(cell).not.toBeNull();
      expect(cell?.textContent?.trim()).toBe('supportTickets.tenant.platform');
      expect(cell?.textContent?.trim()).not.toBe('');
    });

    it('says in the filter copy that a tenant filter cannot reach null-tenant tickets', () => {
      const note = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="support-tickets-scope-note"]',
      );
      expect(note?.textContent).toContain('supportTickets.list.tenantFilterNote');
    });
  });

  /**
   * Constraint 5: three shapes — a full UserResource, a `{id, type}` stub, and
   * `null`. `creator.name` must never be assumed, and the object must never be
   * dumped (the User branch carries email/phone/login-security fields).
   */
  describe('creator union', () => {
    it('renders the customer name for a User creator', async () => {
      TestBed.resetTestingModule();
      await configure([userCreatorTicket()]);

      const cell = creatorCell();
      expect(cell?.textContent?.trim()).toBe('Sara Ali');
      // The row object also carries the customer's contact and security
      // fields; none of them belong in the queue.
      const host = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(host).not.toContain('sara@example.com');
      expect(host).not.toContain('login_attempts');
    });

    it('renders a translated kind plus id for a non-user stub', () => {
      expect(creatorCell()?.textContent?.trim()).toBe('supportTickets.actors.tenant-admin #9');
    });

    it('renders a neutral placeholder when the creator is null', async () => {
      TestBed.resetTestingModule();
      await configure([{ ...tenantTicket(), creator: null }]);

      expect(creatorCell()?.textContent?.trim()).toBe('supportTickets.creator.none');
    });

    function creatorCell(): Element | null {
      return (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="support-ticket-creator-cell"]',
      );
    }
  });

  /** Constraint 6: only the ticket's primary image is serialized on the list. */
  it('renders the ticket thumbnail without a message thread, reply composer or attachment gallery', () => {
    const host = fixture.nativeElement as HTMLElement;
    const thumbnail = host.querySelector('.mat-column-image button[aria-haspopup="dialog"] img');
    expect(thumbnail?.getAttribute('src')).toBe('/ticket-image.webp');
    expect(host.querySelector('.mat-column-subject img')).toBeNull();
    expect(host.querySelector('[data-testid="support-ticket-messages"]')).toBeNull();
    expect(host.querySelector('[data-testid="support-ticket-reply"]')).toBeNull();
    expect(host.querySelector('[data-testid="support-ticket-attachments"]')).toBeNull();
    expect(host.textContent).not.toContain('supportTickets.messages');
  });

  /** No create, delete or bulk route exists on this surface. */
  it('renders no create, delete or bulk control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-support-ticket"]')).toBeNull();
    expect(host.querySelector('[data-testid="support-ticket-delete"]')).toBeNull();
    expect(host.querySelector('[data-testid="bulk-actions"]')).toBeNull();
  });

  it('gates the export control on the generated support-tickets.export key', () => {
    expect(fixture.componentInstance.permissionsMap.export).toBe('support-tickets.export');
    expect(fixture.componentInstance.permissionsMap.show).toBe('support-tickets.show');
    expect(fixture.componentInstance.permissionsMap.update).toBe('support-tickets.update');
  });

  it('offers creator/assignee type filters whose values are fully-qualified class names', () => {
    const creatorType = fixture.componentInstance
      .filterDefinitions()
      .find((filter) => filter.key === 'creatorType');
    const values =
      creatorType && 'options' in creatorType
        ? creatorType.options.map((option) => option.value)
        : [];

    expect(values).toContain(MORPH_ACTOR_CLASSES.user);
    expect(values).toContain('Modules\\Admin\\App\\Models\\Admin');
  });

  it('links the detail route for a row', () => {
    expect(fixture.componentInstance.detailLink(tenantTicket())).toEqual([
      '/support-tickets',
      1204,
    ]);
  });
});

function page(items: readonly SupportTicket[]): Paginated<SupportTicket> {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}

function dropdownPage(items: readonly { id: number; name: string }[]) {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: items.length,
    },
  };
}

function tenantTicket(): SupportTicket {
  return {
    id: 1204,
    tenant_id: 3,
    tenant_name: 'Acme Store',
    subject: 'Order never arrived',
    description: 'The courier marked it delivered.',
    image_url: '/ticket-image.webp',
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

/** `tenant_id` is nullable — a platform-level ticket with no owning tenant. */
function platformTicket(): SupportTicket {
  return { ...tenantTicket(), id: 1205, tenant_id: null, tenant_name: null };
}

/** The `User` branch of the creator union: a full UserResource. */
function userCreatorTicket(): SupportTicket {
  return {
    ...tenantTicket(),
    id: 1206,
    creator: {
      id: 45,
      name: 'Sara Ali',
      username: 'sara',
      phone: '+201000000000',
      email: 'sara@example.com',
      is_active: 1,
      blocked: 0,
      tenant_id: 3,
      login_attempts: 0,
    },
  };
}
