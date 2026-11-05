import { TestBed } from '@angular/core/testing';
import { DetailSectionComponent } from './detail-section.component';

describe('DetailSectionComponent', () => {
  it('uses a semantic section heading and preserves a zero count', () => {
    const fixture = TestBed.createComponent(DetailSectionComponent);
    fixture.componentRef.setInput('title', 'Payments');
    fixture.componentRef.setInput('count', 0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('Payments');
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('(0)');
  });
});
