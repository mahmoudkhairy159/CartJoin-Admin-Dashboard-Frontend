import { TestBed } from '@angular/core/testing';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { JsonViewerComponent } from './json-viewer.component';

describe('JsonViewerComponent', () => {
  function render(data: unknown, inlineFlat = true) {
    TestBed.configureTestingModule({
      imports: [JsonViewerComponent],
      providers: [provideTranslateStub()],
    });
    const fixture = TestBed.createComponent(JsonViewerComponent);
    fixture.componentRef.setInput('title', 'Properties');
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('inlineFlat', inlineFlat);
    fixture.detectChanges();
    return fixture;
  }

  it('shows flat properties directly as definition rows', () => {
    const fixture = render({ enabled: true, amount: '10.00', note: null });
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('button')).toBeNull();
    expect(host.querySelectorAll('dt').length).toBe(3);
    expect(host.textContent).toContain('10.00');
  });

  it('preserves nested values beside scalar values in a single disclosure', () => {
    const data = { event: 'changed', old: { amount: '10.00' }, attributes: { amount: '20.00' } };
    const fixture = render(data);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('button').length).toBe(1);
    expect(host.querySelector('pre')).toBeNull();
    host.querySelector('button')!.click();
    fixture.detectChanges();
    expect(JSON.parse(host.querySelector('pre')!.textContent!)).toEqual(data);
    expect(host.querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps the default disclosure behavior for existing consumers', () => {
    const fixture = render({ source: 'manual' }, false);
    expect((fixture.nativeElement as HTMLElement).querySelector('button')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('dl')).toBeNull();
  });
});
