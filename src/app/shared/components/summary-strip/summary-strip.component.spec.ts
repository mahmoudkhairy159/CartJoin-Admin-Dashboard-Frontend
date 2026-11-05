import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SummaryStripComponent } from './summary-strip.component';

@Component({
  imports: [SummaryStripComponent],
  template:
    '<app-summary-strip label="Summary"><div><dt>Total</dt><dd><bdi dir="ltr">123.40</bdi></dd></div></app-summary-strip>',
})
class HostComponent {}

describe('SummaryStripComponent', () => {
  it('labels the summary landmark and preserves semantic projected facts', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('section').getAttribute('aria-label')).toBe(
      'Summary',
    );
    expect(fixture.nativeElement.querySelector('dl dt').textContent).toBe('Total');
    expect(fixture.nativeElement.querySelector('dl dd bdi').textContent).toBe('123.40');
  });
});
