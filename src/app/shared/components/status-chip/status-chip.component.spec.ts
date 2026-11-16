import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StatusChipComponent } from './status-chip.component';

describe('StatusChipComponent', () => {
  let fixture: ComponentFixture<StatusChipComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StatusChipComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(StatusChipComponent);
    fixture.componentRef.setInput('value', 'active');
    fixture.detectChanges();
  });

  it('renders the mapped label for a known value', () => {
    fixture.componentRef.setInput('labelMap', { active: 'Enabled' });
    fixture.detectChanges();

    expect(badgeLabel()).toBe('Enabled');
  });

  it('maps a numeric value through the label map as well', () => {
    fixture.componentRef.setInput('value', 1);
    fixture.componentRef.setInput('labelMap', { 1: 'Active' });
    fixture.detectChanges();

    expect(badgeLabel()).toBe('Active');
  });

  it('falls back to the raw value when the map has no entry for it', () => {
    fixture.componentRef.setInput('labelMap', { active: 'Enabled' });
    fixture.componentRef.setInput('value', 'mystery');
    fixture.detectChanges();

    expect(badgeLabel()).toBe('mystery');
  });

  it('stringifies a numeric fallback value', () => {
    fixture.componentRef.setInput('value', 3);
    fixture.detectChanges();

    expect(badgeLabel()).toBe('3');
  });

  it('derives the boolean-ish triad: 1 success, 0 muted, everything else neutral', () => {
    fixture.componentRef.setInput('value', 1);
    fixture.detectChanges();

    expect(host().classList).toContain('app-status-chip--success');
    expect(badge()?.classList).toContain('delivered');
    expect(badge()?.classList).not.toContain('outOfStock');

    fixture.componentRef.setInput('value', 0);
    fixture.detectChanges();

    expect(host().classList).toContain('app-status-chip--muted');
    expect(badge()?.classList).not.toContain('outOfStock');
    expect(badge()?.classList).not.toContain('delivered');

    fixture.componentRef.setInput('value', 2);
    fixture.detectChanges();

    expect(host().classList).toContain('app-status-chip--neutral');
    expect(badge()?.classList).not.toContain('delivered');
    expect(badge()?.classList).not.toContain('outOfStock');
  });

  it('pins an explicit variant over the boolean-ish derivation', () => {
    // A polarity-inverted column (e.g. `blocked = 1`) must read as danger.
    fixture.componentRef.setInput('value', 1);
    fixture.componentRef.setInput('variant', 'danger');
    fixture.detectChanges();

    expect(host().classList).toContain('app-status-chip--danger');
    expect(badge()?.classList).toContain('outOfStock');
    expect(host().classList).not.toContain('app-status-chip--success');
  });

  it('renders the optional icon aria-hidden and omits it without one', () => {
    expect(host().querySelector('i')).toBeNull();

    fixture.componentRef.setInput('icon', 'ri-check-line');
    fixture.detectChanges();

    const icon = host().querySelector('i');
    expect(icon).not.toBeNull();
    expect(icon?.className).toBe('ri-check-line');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
  });

  it('swaps the tinted fill for an outlined chip when requested', () => {
    expect(host().classList).not.toContain('app-status-chip--outline');

    fixture.componentRef.setInput('outline', true);
    fixture.detectChanges();

    expect(host().classList).toContain('app-status-chip--outline');
  });

  it('re-renders label and variant from changed signal inputs despite OnPush', () => {
    fixture.componentRef.setInput('value', 0);
    fixture.componentRef.setInput('labelMap', { 0: 'Blocked' });
    fixture.componentRef.setInput('variant', 'danger');
    fixture.detectChanges();

    expect(badgeLabel()).toBe('Blocked');
    expect(host().classList).toContain('app-status-chip--danger');
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function badge(): Element | null {
    return host().querySelector('.app-status-chip__badge');
  }

  function badgeLabel(): string {
    return host().querySelector('.app-status-chip__label')?.textContent ?? '';
  }
});
