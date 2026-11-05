import { TestBed } from '@angular/core/testing';
import { MoneySummaryComponent } from './money-summary.component';

describe('MoneySummaryComponent', () => {
  it('renders exact decimal strings and identifies the total without arithmetic', () => {
    const fixture = TestBed.createComponent(MoneySummaryComponent);
    fixture.componentRef.setInput('rows', [
      { label: 'Subtotal', value: '9007199254740993.10' },
      { label: 'Total', value: '0.00', total: true },
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('bdi').textContent).toBe('9007199254740993.10');
    expect(fixture.nativeElement.querySelector('.app-money-summary__total bdi').textContent).toBe(
      '0.00',
    );
    expect(fixture.nativeElement.querySelector('bdi').getAttribute('dir')).toBe('ltr');
  });
});
