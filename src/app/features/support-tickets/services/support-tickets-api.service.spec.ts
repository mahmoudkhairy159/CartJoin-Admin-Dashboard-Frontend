import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicket } from '@domain/models/support-ticket.model';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { MORPH_ACTOR_CLASSES } from '@shared/utils/morph-actor';
import { apiUrl } from '../../../../testing/api-url';
import { SupportTicketsApiService } from './support-tickets-api.service';

/**
 * Pinned against `Modules/SupportTicket/routes/admin-api.php:14-23`.
 *
 * Five registrations, four operations: `PUT` and `PATCH` are the same
 * controller method behind the same FormRequest, so exactly one verb may ever
 * leave this service.
 */
describe('SupportTicketsApiService', () => {
  let service: SupportTicketsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(SupportTicketsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('list', () => {
    it('lists on /support-tickets defaulting to page 1 and the server default per_page of 10', () => {
      service.listRecords().subscribe();

      const request = http.expectOne(apiUrl('/support-tickets?page=1&per_page=10'));
      expect(request.request.method).toBe('GET');
      request.flush(pageEnvelope([]));
    });

    it('sends every whitelisted filter, with dateRange as a two-element array', () => {
      let result: Paginated<SupportTicket> | undefined;

      service
        .listRecords({
          page: 2,
          per_page: 25,
          search: 'carrier',
          status: SupportTicketStatus.REVIEWING,
          priority: SupportTicketPriority.URGENT,
          tenantId: 3,
          creatorType: MORPH_ACTOR_CLASSES.user,
          creatorId: 45,
          assignedType: MORPH_ACTOR_CLASSES.admin,
          assignedId: 12,
          reviewedBy: 7,
          dateRange: ['2026-08-01', '2026-08-31'],
        })
        .subscribe((value) => {
          result = value;
        });

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/support-tickets'),
      );
      const params = request.request.params;

      expect(params.get('page')).toBe('2');
      expect(params.get('per_page')).toBe('25');
      expect(params.get('search')).toBe('carrier');
      expect(params.get('status')).toBe('2');
      expect(params.get('priority')).toBe('4');
      expect(params.get('tenantId')).toBe('3');
      expect(params.get('creatorId')).toBe('45');
      expect(params.get('assignedId')).toBe('12');
      expect(params.get('reviewedBy')).toBe('7');
      // `SupportTicketFilter::dateRange()` requires `count($dates) === 2`; a
      // comma-joined scalar is silently ignored.
      expect(params.get('dateRange[0]')).toBe('2026-08-01');
      expect(params.get('dateRange[1]')).toBe('2026-08-31');
      expect(params.has('dateRange')).toBe(false);

      request.flush(pageEnvelope([ticketRow()]));
      expect(result?.items[0]?.id).toBe(1204);
    });

    /**
     * The filters compare against the raw stored morph string, not the
     * `class_basename` the Resource returns.
     */
    it('serializes creatorType and assignedType as fully-qualified class names', () => {
      service
        .listRecords({
          creatorType: MORPH_ACTOR_CLASSES.user,
          assignedType: MORPH_ACTOR_CLASSES['tenant-admin'],
        })
        .subscribe();

      const request = http.expectOne((candidate) => candidate.url === apiUrl('/support-tickets'));
      expect(request.request.params.get('creatorType')).toBe('Modules\\User\\App\\Models\\User');
      expect(request.request.params.get('assignedType')).toBe(
        'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
      );
      request.flush(pageEnvelope([]));
    });

    it('sends a supported sort but never an unsupported one', () => {
      service.listRecords({ sort: { field: 'created_at', direction: 'asc' } }).subscribe();
      const supported = http.expectOne((candidate) => candidate.url === apiUrl('/support-tickets'));
      expect(supported.request.params.get('sortBy')).toBe('created_at');
      expect(supported.request.params.get('sortDirection')).toBe('asc');
      supported.flush(pageEnvelope([]));

      // `indexSortableColumns()` is not overridden, so `priority` silently
      // falls back to `created_at DESC` server-side — sending it would make the
      // URL claim a sort the backend never applied.
      service.listRecords({ sort: { field: 'priority', direction: 'desc' } }).subscribe();
      const unsupported = http.expectOne(
        (candidate) => candidate.url === apiUrl('/support-tickets'),
      );
      expect(unsupported.request.params.has('sortBy')).toBe(false);
      expect(unsupported.request.params.has('sortDirection')).toBe(false);
      unsupported.flush(pageEnvelope([]));
    });

    it('never attaches X-Tenant-ID — cross-tenant scoping is ?tenantId= only', () => {
      service.listRecords({ tenantId: 3 }).subscribe();
      const list = http.expectOne((candidate) => candidate.url === apiUrl('/support-tickets'));
      expect(list.request.headers.has('X-Tenant-ID')).toBe(false);
      expect(list.request.params.get('tenantId')).toBe('3');
      list.flush(pageEnvelope([]));

      service.show(1204).subscribe();
      const show = http.expectOne(apiUrl('/support-tickets/1204'));
      expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
      show.flush({ success: true, statusCode: 200, data: ticketRow() });

      service.updateTicket(1204, { status: SupportTicketStatus.RESOLVED }, formWriteOptions())
        .subscribe();
      const update = http.expectOne(apiUrl('/support-tickets/1204'));
      expect(update.request.headers.has('X-Tenant-ID')).toBe(false);
      update.flush(messageOnlyEnvelope());
    });
  });

  describe('show', () => {
    it('shows on /support-tickets/{id}', () => {
      let result: SupportTicket | undefined;
      service.show(1204).subscribe((value) => {
        result = value;
      });

      const request = http.expectOne(apiUrl('/support-tickets/1204'));
      expect(request.request.method).toBe('GET');
      request.flush({ success: true, statusCode: 200, data: ticketRow() });

      expect(result?.subject).toBe('Order never arrived');
    });
  });

  describe('update', () => {
    it('issues a single PUT with a JSON body — never PATCH, never a POST _method spoof', () => {
      service
        .updateTicket(
          1204,
          {
            response: 'We are checking with the carrier.',
            status: SupportTicketStatus.RESOLVED,
            priority: SupportTicketPriority.HIGH,
            assigned_id: 12,
            assigned_type: MORPH_ACTOR_CLASSES.admin,
          },
          formWriteOptions(),
        )
        .subscribe();

      const request = http.expectOne(apiUrl('/support-tickets/1204'));
      expect(request.request.method).toBe('PUT');
      // Constraint 9: JSON, never FormData. There is no POST route to spoof
      // against — a spoofed POST would be a 405.
      expect(request.request.body instanceof FormData).toBe(false);
      expect(request.request.body).toEqual({
        response: 'We are checking with the carrier.',
        status: 3,
        priority: 3,
        assigned_id: 12,
        assigned_type: 'Modules\\Admin\\App\\Models\\Admin',
      });

      request.flush(messageOnlyEnvelope());
      http.verify();
    });

    it('sends only the six permitted keys — never reviewed_by or reviewed_at', () => {
      service
        .updateTicket(1204, { status: SupportTicketStatus.REVIEWING }, formWriteOptions())
        .subscribe();

      const request = http.expectOne(apiUrl('/support-tickets/1204'));
      const body = request.request.body as Record<string, unknown>;
      const permitted = [
        'subject',
        'response',
        'status',
        'priority',
        'assigned_id',
        'assigned_type',
      ];

      expect(Object.keys(body).every((key) => permitted.includes(key))).toBe(true);
      // Both are stamped server-side and stripped by `$request->validated()`.
      expect('reviewed_by' in body).toBe(false);
      expect('reviewed_at' in body).toBe(false);
      // Not writable on this surface either.
      expect('tenant_id' in body).toBe(false);
      expect('description' in body).toBe(false);
      expect('image' in body).toBe(false);

      request.flush(messageOnlyEnvelope());
    });

    /**
     * Constraint 1: `handleUpdate()` answers with `messageResponse(...)` and no
     * `data`, so `ApiClient.unwrap` yields `undefined`. That is a **success**.
     */
    it('treats a message-only response with no data as success', () => {
      let completed = false;
      let errored = false;
      let emitted: unknown = 'unset';

      service
        .updateTicket(1204, { priority: SupportTicketPriority.LOW }, formWriteOptions())
        .subscribe({
          next: (value) => {
            emitted = value;
          },
          error: () => {
            errored = true;
          },
          complete: () => {
            completed = true;
          },
        });

      http.expectOne(apiUrl('/support-tickets/1204')).flush(messageOnlyEnvelope());

      expect(errored).toBe(false);
      expect(completed).toBe(true);
      expect(emitted).toBeUndefined();
    });
  });

  describe('export', () => {
    it('issues one GET to /support-tickets/export as a blob, with no polling', () => {
      let blob: Blob | undefined;
      service.exportFile().subscribe((value) => {
        blob = value;
      });

      const request = http.expectOne((candidate) =>
        candidate.url === apiUrl('/support-tickets/export'),
      );
      expect(request.request.method).toBe('GET');
      expect(request.request.responseType).toBe('blob');

      request.flush(new Blob(['workbook']));
      expect(blob).toBeInstanceOf(Blob);

      // No job id, no status poll, no download endpoint: the sync pattern has
      // exactly one request.
      http.verify();
    });

    /**
     * Constraint 11: `exportFilters()` is `$request->all()` and the server
     * remembers nothing, so anything omitted here silently widens the file.
     */
    it('re-sends the currently active filters, minus paging and sort', () => {
      service
        .exportFile({
          page: 3,
          per_page: 25,
          search: 'carrier',
          status: SupportTicketStatus.REJECTED,
          tenantId: 3,
          creatorType: MORPH_ACTOR_CLASSES.user,
          sort: { field: 'created_at', direction: 'asc' },
        })
        .subscribe();

      const request = http.expectOne((candidate) =>
        candidate.url === apiUrl('/support-tickets/export'),
      );
      const params = request.request.params;

      expect(params.get('search')).toBe('carrier');
      expect(params.get('status')).toBe('4');
      expect(params.get('tenantId')).toBe('3');
      expect(params.get('creatorType')).toBe('Modules\\User\\App\\Models\\User');
      expect(params.has('page')).toBe(false);
      expect(params.has('per_page')).toBe(false);
      expect(params.has('sortBy')).toBe(false);

      request.flush(new Blob(['workbook']));
    });
  });

  /**
   * Every inherited operation with no route behind it is disabled, so a
   * component cannot reach a 404/405 through autocomplete.
   */
  it('exposes no create, delete, toggle, multipart, import or async-export call', () => {
    expect(service.create).toBeUndefined();
    expect(service.destroy).toBeUndefined();
    expect(service.update).toBeUndefined();
    expect(service.updateMultipart).toBeUndefined();
    expect(service.toggleActive).toBeUndefined();
    expect(service.listDropdown).toBeUndefined();
    expect(service.startExport).toBeUndefined();
    expect(service.exportStatus).toBeUndefined();
    expect(service.downloadExport).toBeUndefined();
    expect(service.startImport).toBeUndefined();
    expect(service.startImportValidation).toBeUndefined();
    expect(service.importValidationStatus).toBeUndefined();
  });
});

function pageEnvelope(items: readonly SupportTicket[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 10,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}

/** Constraint 1: the update answers with a message and **no** `data` key. */
function messageOnlyEnvelope() {
  return {
    success: true,
    statusCode: 200,
    message: 'Support ticket updated successfully',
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
    status_label: 'Reviewing',
    priority: SupportTicketPriority.URGENT,
    priority_label: 'Urgent',
    response: null,
    creator: { id: 9, type: 'TenantAdmin' },
    assigned: { id: 12, type: 'Admin' },
    reviewed_by: { id: 7, name: 'Ops Admin' },
    reviewed_at: null,
    created_at: '2026-08-01T10:00:00+00:00',
    updated_at: '2026-08-01T10:00:00+00:00',
  };
}
