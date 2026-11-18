import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { SummaryStripComponent } from './summary-strip.component';

@Component({
  imports: [SummaryStripComponent],
  template:
    '<app-summary-strip label="Summary"><div><dt>Total</dt><dd><bdi dir="ltr">123.40</bdi></dd></div></app-summary-strip>',
})
class HostComponent {}

@Component({
  imports: [SummaryStripComponent],
  template: `<app-summary-strip label="Summary" [recordId]="id()" [recordIdLabel]="idLabel()"
    ><div class="app-summary-strip__fact">
      <dt>Created</dt>
      <dd>today</dd>
    </div></app-summary-strip
  >`,
})
class IdHostComponent {
  readonly id = signal<string | number | null>(26);
  readonly idLabel = signal('table.columns.id');
}

describe('SummaryStripComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTranslateStub()] });
  });

  it('labels the summary landmark and preserves semantic projected facts', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('section').getAttribute('aria-label')).toBe(
      'Summary',
    );
    expect(fixture.nativeElement.querySelector('dl dt').textContent).toBe('Total');
    expect(fixture.nativeElement.querySelector('dl dd bdi').textContent).toBe('123.40');
    expect(fixture.nativeElement.querySelector('[data-testid="record-id"]')).toBeNull();
  });

  it('leads with a copyable ID fact styled like the other facts', () => {
    const fixture = TestBed.createComponent(IdHostComponent);
    fixture.detectChanges();
    const facts = fixture.nativeElement.querySelectorAll('dl > div');
    const idFact = facts[0] as HTMLElement;
    expect(idFact.dataset['testid']).toBe('record-id');
    expect(idFact.classList.contains('app-summary-strip__fact')).toBe(true);
    expect(idFact.querySelector('dt')?.textContent).toContain('table.columns.id');
    expect(idFact.querySelector('bdi[dir="ltr"]')?.textContent).toBe('26');
    expect(idFact.querySelector('app-copy-button')).not.toBeNull();
    expect((facts[1] as HTMLElement).querySelector('dt')?.textContent).toBe('Created');
  });

  it('supports a custom ID label and hides the fact when there is no ID', () => {
    const fixture = TestBed.createComponent(IdHostComponent);
    fixture.componentInstance.idLabel.set('wallet.cases.columns.reference');
    fixture.componentInstance.id.set('9f1c-uuid');
    fixture.detectChanges();
    const idFact = fixture.nativeElement.querySelector('[data-testid="record-id"]');
    expect(idFact.querySelector('dt').textContent).toContain('wallet.cases.columns.reference');
    expect(idFact.querySelector('bdi').textContent).toBe('9f1c-uuid');

    fixture.componentInstance.id.set(null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="record-id"]')).toBeNull();
  });
});
