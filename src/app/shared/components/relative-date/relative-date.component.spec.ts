import { registerLocaleData } from '@angular/common';
import ar from '@angular/common/locales/ar';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18nService } from '@core/i18n/i18n.service';
import { RelativeDateComponent } from './relative-date.component';

describe('RelativeDateComponent', () => {
  const language = signal<'en' | 'ar'>('en');
  beforeEach(() => {
    registerLocaleData(ar);
    language.set('en');
    TestBed.configureTestingModule({
      imports: [RelativeDateComponent],
      providers: [{ provide: I18nService, useValue: { language } }],
    });
  });
  function create(value: string | null) {
    const fixture = TestBed.createComponent(RelativeDateComponent);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('referenceTime', Date.parse('2026-11-05T12:00:00Z'));
    fixture.detectChanges();
    return fixture;
  }
  it('normalizes SQL backend UTC and keeps the absolute instant visible beside the relative text', () => {
    const fixture = create('2026-11-05 10:00:00');
    const time = fixture.nativeElement.querySelector('time') as HTMLElement;
    expect(time.textContent).toBe(fixture.componentInstance.absolute());
    expect(time.getAttribute('datetime')).toBe('2026-11-05T10:00:00.000Z');
    expect(time.hasAttribute('tabindex')).toBe(false);
    expect(
      fixture.nativeElement.querySelector('.app-relative-date__relative').textContent,
    ).toContain('2 hours ago');
  });
  it('formats future values and reacts to the Arabic locale', () => {
    const fixture = create('2026-11-07T12:00:00Z');
    expect(fixture.componentInstance.display()).toBe('in 2 days');
    language.set('ar');
    fixture.detectChanges();
    expect(fixture.componentInstance.display()).toBe(
      new Intl.RelativeTimeFormat('ar', { numeric: 'auto' }).format(2, 'day'),
    );
  });
  it('keeps calendar-only dates absolute without converting them into instants', () => {
    const fixture = create('2026-11-01');
    const time = fixture.nativeElement.querySelector('time') as HTMLElement;
    expect(time.getAttribute('datetime')).toBe('2026-11-01');
    expect(time.textContent).toBe('November 1, 2026');
    expect(time.hasAttribute('tabindex')).toBe(false);
  });
  it.each([null, '', 'invalid', '2026-02-31'])('keeps the empty placeholder for %s', (value) => {
    const fixture = create(value);
    expect(fixture.nativeElement.querySelector('time')).toBeNull();
    expect(fixture.nativeElement.textContent.trim()).toBe('—');
  });
});
