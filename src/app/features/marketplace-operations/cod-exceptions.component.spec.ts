import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { ORDER_PERMISSIONS } from '@features/orders/orders.permissions';
import { PAYMENT_PERMISSIONS } from '@features/payments/payments.permissions';
import { SHIPMENT_PERMISSIONS } from '@features/shipments/shipments.permissions';
import { of, Subject } from 'rxjs';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { CodException, CodExceptionPage } from './cod-exception.model';
import { CodExceptionsComponent } from './cod-exceptions.component';
import { OperationsApiService } from './operations-api.service';
import { OPERATIONS_PERMISSIONS } from './operations.permissions';

describe('COD statement exception workspace', () => {
  it('requires a selected tenant and clears rows and paging when the tenant changes', async () => {
    const responses: Subject<CodExceptionPage>[] = [];
    const api = {
      codStatementExceptions: vi.fn(() => {
        const result = new Subject<CodExceptionPage>();
        responses.push(result);
        return result;
      }),
    };
    await TestBed.configureTestingModule({
      imports: [CodExceptionsComponent],
      providers: [provideTranslateStub(), { provide: OperationsApiService, useValue: api }],
    })
      .overrideComponent(CodExceptionsComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const fixture = TestBed.createComponent(CodExceptionsComponent);
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('tenantId', null);
    fixture.detectChanges();
    expect(api.codStatementExceptions).not.toHaveBeenCalled();

    fixture.componentRef.setInput('tenantId', 7);
    fixture.detectChanges();
    expect(api.codStatementExceptions).toHaveBeenLastCalledWith(7, 1);
    const firstPage: CodExceptionPage = {
      items: [{ id: 11, tenant_id: 7, variance_amount: '-0.01' } as CodException],
      pagination: { current_page: 1, per_page: 15, total: 30, last_page: 2 },
    };
    responses[0]!.next(firstPage);
    expect(component.data()?.items[0]?.variance_amount).toBe('-0.01');
    component.changePage(2);
    fixture.detectChanges();
    expect(api.codStatementExceptions).toHaveBeenLastCalledWith(7, 2);

    fixture.componentRef.setInput('tenantId', 14);
    fixture.detectChanges();
    expect(component.data()).toBeNull();
    expect(api.codStatementExceptions).toHaveBeenLastCalledWith(14, 1);
    responses[1]!.next(firstPage);
    expect(component.data()).toBeNull();
  });

  it('links only to records whose independent permissions the operator has', async () => {
    const row: CodException = {
      id: 4,
      tenant_id: 7,
      binding_id: 8,
      batch_id: 5,
      statement_reference: 'ST-A',
      booking_id: 6,
      order_id: 11,
      shipment_id: 12,
      payment_id: 13,
      tracking_number: '00042',
      currency: 'EGP',
      expected_amount: '12.00',
      transfer_amount: '11.99',
      variance_amount: '-0.01',
      reason: 'transfer_short',
      created_at: '2026-11-19T10:00:00Z',
    };
    await TestBed.configureTestingModule({
      imports: [CodExceptionsComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        {
          provide: OperationsApiService,
          useValue: {
            codStatementExceptions: () =>
              of({
                items: [row],
                pagination: { current_page: 1, per_page: 15, total: 1, last_page: 1 },
              }),
          },
        },
      ],
    }).compileComponents();
    const session = TestBed.inject(SessionStore);
    const setPermissions = (permissions: PermissionKey[]) =>
      session.setAdmin({
        role: { permission_type: RolePermissionType.CUSTOM, permissions },
      } as Administrator);
    setPermissions([OPERATIONS_PERMISSIONS.showCodStatements, SHIPMENT_PERMISSIONS.show]);
    const fixture = TestBed.createComponent(CodExceptionsComponent);
    fixture.componentRef.setInput('tenantId', 7);
    fixture.detectChanges();
    await fixture.whenStable();
    const links = () =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a'), (link) =>
        link.getAttribute('href'),
      );
    expect(links()).toContain('/shipments/12');
    expect(links()).not.toContain('/orders/11');
    expect(links()).not.toContain('/payments/13');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('-0.01 EGP');

    setPermissions([
      OPERATIONS_PERMISSIONS.showCodStatements,
      ORDER_PERMISSIONS.show,
      PAYMENT_PERMISSIONS.show,
    ]);
    fixture.detectChanges();
    expect(links()).not.toContain('/shipments/12');
    expect(links()).toContain('/orders/11');
    expect(links()).toContain('/payments/13');
  });
});
