import { TestBed } from '@angular/core/testing';

import { LoadingBlockComponent } from './loading-block.component';

describe('LoadingBlockComponent', () => {
  it('matches the table columns and announces loading once', () => {
    const fixture = TestBed.createComponent(LoadingBlockComponent);
    fixture.componentRef.setInput('layout', 'table');
    fixture.componentRef.setInput('label', 'Loading orders');
    fixture.componentRef.setInput('columnCount', 7);
    fixture.componentRef.setInput('repeat', 4);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const rows = [...host.querySelectorAll('.skeleton-row')];
    expect(rows).toHaveLength(4);
    expect(rows.every((row) => row.querySelectorAll('.cell').length === 7)).toBe(true);
    expect(host.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(host.querySelector('[role="status"]')?.textContent).toContain('Loading orders');
    expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(host.querySelector('cj-page-loader')).toBeNull();
  });

  it('reserves a detail header and body while leaving visual shapes decorative', () => {
    const fixture = TestBed.createComponent(LoadingBlockComponent);
    fixture.componentRef.setInput('layout', 'detail');
    fixture.componentRef.setInput('label', 'Loading details');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.detail-heading [aria-hidden="true"] .avatar')).not.toBeNull();
    expect(host.querySelector('.skeleton-card')).not.toBeNull();
    expect(host.querySelectorAll('[role="status"]')).toHaveLength(1);
  });
});
