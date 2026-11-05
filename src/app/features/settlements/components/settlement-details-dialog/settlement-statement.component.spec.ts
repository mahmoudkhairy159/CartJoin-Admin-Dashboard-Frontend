import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { MatSelect } from '@angular/material/select';
import { Subject, of, throwError } from 'rxjs';
import { SettlementLineType } from '@domain/enums/settlement-line-type';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { DataTableComponent } from '@shared/components/data-table/data-table.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { SettlementDetail, SettlementLine } from '../../models/settlement-detail.model';
import { SettlementsApiService } from '../../services/settlements-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { SettlementStatementComponent } from './settlement-statement.component';

const detail: SettlementDetail = {
  id: 501,
  tenant_id: 4,
  vendor_id: 12,
  currency_id: 1,
  currency_code: 'EGP',
  settlement_number: 'STL-501',
  period_start: '2026-08-01',
  period_end: '2026-08-31',
  gross_amount: '1240.50',
  commission_amount: '124.05',
  net_amount: '1116.45',
  carry_forward_amount: '0.00',
  status: SettlementStatus.CLOSED,
  status_label: 'Closed',
  calculation_hash: null,
  closed_at: null,
  approved_at: null,
  disputed_at: null,
  paid_at: null,
  approval_note: null,
  dispute_reason: null,
  failure_reason: null,
  created_at: null,
  updated_at: null,
  lines_count: 16,
  lines_summary: [
    { line_type: SettlementLineType.SALE, line_type_label: 'Sale', amount: '1234567890.50' },
    { line_type: SettlementLineType.REFUND, line_type_label: 'Refund', amount: '-12.30' },
    { line_type: SettlementLineType.FEE, line_type_label: 'Fee', amount: '0.00' },
  ],
};
const line: SettlementLine = {
  id: 1,
  settlement_id: 501,
  currency_id: 1,
  currency: { id: 1, code: 'EGP', symbol: null },
  source_type: 'commission',
  source_id: 123,
  source_label: 'Commission #123',
  amount: '-12.30',
  line_type: SettlementLineType.REFUND,
  line_type_label: 'Refund',
  description: 'Returned item',
  effective_at: '2026-08-03T00:00:00Z',
  created_at: null,
};
function page(items: SettlementLine[] = [line], current_page = 1) {
  return {
    items,
    pagination: { total: 16, per_page: 15, current_page, last_page: 2, from: 1, to: 15 },
  };
}

describe('SettlementStatementComponent', () => {
  let fixture: ComponentFixture<SettlementStatementComponent>;
  const api = { getSettlement: vi.fn(), listSettlementLines: vi.fn() };

  beforeEach(async () => {
    api.getSettlement.mockReset().mockReturnValue(of(detail));
    api.listSettlementLines.mockReset().mockReturnValue(of(page()));
    await TestBed.configureTestingModule({
      imports: [SettlementStatementComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        provideTranslateStub(),
        { provide: SettlementsApiService, useValue: api },
      ],
    }).compileComponents();
    signInWith(['commission.show']);
    fixture = TestBed.createComponent(SettlementStatementComponent);
    fixture.componentRef.setInput('settlementId', 501);
  });

  it('renders exact summary strings, excludes zero types and emits refreshed detail', async () => {
    const loaded = vi.fn();
    fixture.componentInstance.detailLoaded.subscribe(loaded);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.statement-summary')?.textContent).toContain('1234567890.50 EGP');
    expect(host.querySelector('.statement-summary')?.textContent).toContain('-12.30 EGP');
    expect(host.querySelector('.statement-summary')?.textContent).not.toContain('0.00');
    expect(host.querySelectorAll('.statement-summary > div')).toHaveLength(2);
    expect(loaded).toHaveBeenCalledWith(detail);
    expect(host.querySelector('.statement-negative')).not.toBeNull();
  });

  it('requests page two through the shared paginator', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    const paginator = fixture.debugElement.query(By.directive(PaginatorComponent))
      .componentInstance as PaginatorComponent<SettlementLine>;
    paginator.onPage({ pageIndex: 1, pageSize: 15, length: 16 });
    fixture.detectChanges();
    expect(api.listSettlementLines).toHaveBeenLastCalledWith(501, {
      page: 2,
      per_page: 15,
      lineType: undefined,
    });
  });

  it('sends the selected generated line type and resets page one', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.changePage({ page: 2, per_page: 25 });
    fixture.detectChanges();
    const select = fixture.debugElement.query(By.directive(MatSelect))
      .componentInstance as MatSelect;
    select.selectionChange.emit({ source: select, value: SettlementLineType.REFUND });
    fixture.detectChanges();
    expect(api.listSettlementLines).toHaveBeenLastCalledWith(501, {
      page: 1,
      per_page: 25,
      lineType: SettlementLineType.REFUND,
    });
  });

  it('shows empty state without a table', async () => {
    api.listSettlementLines.mockReturnValue(of(page([])));
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'settlements.statement.empty',
    );
    expect(fixture.debugElement.query(By.directive(DataTableComponent))).toBeNull();
  });

  it('keeps breakdown visible on a lines failure and retries the failed section', async () => {
    api.listSettlementLines.mockReturnValue(throwError(() => ({ statusCode: 500 })));
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('1234567890.50');
    api.listSettlementLines.mockReturnValue(of(page()));
    fixture.debugElement.query(By.directive(ErrorStateComponent)).componentInstance.retry.emit();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(api.getSettlement).toHaveBeenCalledTimes(1);
    expect(api.listSettlementLines).toHaveBeenCalledTimes(2);
    expect(fixture.debugElement.query(By.directive(DataTableComponent))).not.toBeNull();
  });

  it('renders a section not-found state and can retry detail independently', async () => {
    api.getSettlement.mockReturnValue(throwError(() => ({ statusCode: 404 })));
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'settlements.statement.notFound',
    );
    api.getSettlement.mockReturnValue(of(detail));
    fixture.debugElement.query(By.directive(ErrorStateComponent)).componentInstance.retry.emit();
    fixture.detectChanges();
    expect(api.getSettlement).toHaveBeenCalledTimes(2);
    expect(api.listSettlementLines).toHaveBeenCalledTimes(1);
  });

  it('shows skeletons while requests are pending and cancels on destroy', () => {
    const pending = new Subject<SettlementDetail>();
    api.getSettlement.mockReturnValue(pending);
    api.listSettlementLines.mockReturnValue(new Subject());
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('app-skeleton')).toHaveLength(2);
    fixture.destroy();
    expect(pending.observed).toBe(false);
  });

  it('links a known source and never renders raw FQCNs', async () => {
    api.listSettlementLines.mockReturnValue(
      of(
        page([
          line,
          {
            ...line,
            id: 2,
            source_type: 'Unknown\\Model',
            source_label: 'Unknown source #9',
            source_id: 9,
          },
          { ...line, id: 3, source_type: 'Unknown\\Model', source_label: 'Unknown\\Model' },
        ]),
      ),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href="/commissions/123"]')).not.toBeNull();
    expect(host.textContent).toContain('Unknown source #9');
    expect(host.textContent).not.toContain('Modules\\');
    expect(host.textContent).not.toContain('Unknown\\Model');
  });

  it('keeps source labels readable without destination permission', async () => {
    signInWith([]);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Commission #123');
    expect(host.querySelector('a[href="/commissions/123"]')).toBeNull();
  });
});
