import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DetailHeaderComponent } from './detail-header.component';
import { provideTranslateStub } from '../../../../testing/translate.stub';

@Component({
  standalone: true,
  imports: [DetailHeaderComponent],
  template: `
    <app-detail-header
      title="Support Agent"
      subtitle="support@example.com"
      [initials]="initials()"
      imageUrl=""
      icon="ri-user-star-line"
    >
      <span detailHeaderChips data-testid="header-chip">Active</span>
      <button detailHeaderActions data-testid="header-action" type="button">Edit</button>
      @if (showSecondary()) {
        <button
          detailHeaderSecondaryActions
          data-testid="header-secondary"
          type="button"
          [disabled]="secondaryDisabled()"
        >
          Delete
        </button>
      }
    </app-detail-header>
  `,
})
class DetailHeaderHostComponent {
  readonly initials = signal<string | null>('SA');
  readonly showSecondary = signal(true);
  readonly secondaryDisabled = signal(false);
}

describe('DetailHeaderComponent', () => {
  let fixture: ComponentFixture<DetailHeaderHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DetailHeaderHostComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();
    fixture = TestBed.createComponent(DetailHeaderHostComponent);
    fixture.detectChanges();
  });

  it('renders title, subtitle, initials and both projected slots', () => {
    expect(text()).toContain('Support Agent');
    expect(text()).toContain('support@example.com');
    expect(query('.app-detail-header__avatar')?.textContent?.trim()).toBe('SA');
    expect(query('[data-testid="header-chip"]')).not.toBeNull();
    expect(query('[data-testid="header-action"]')).not.toBeNull();
  });

  it('uses an icon tile when neither an image nor initials are supplied', () => {
    fixture.componentInstance.initials.set(null);
    fixture.detectChanges();

    expect(query('.app-detail-header__avatar--icon .ri-user-star-line')).not.toBeNull();
  });

  it('keeps the primary action outside the overflow and preserves disabled secondary actions', () => {
    expect(query('details [data-testid="header-action"]')).toBeNull();
    expect(query('details [data-testid="header-secondary"]')).not.toBeNull();
    fixture.componentInstance.secondaryDisabled.set(true);
    fixture.detectChanges();
    expect((query('[data-testid="header-secondary"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('closes the disclosure on Escape and returns focus to its trigger', () => {
    const details = query('details') as HTMLDetailsElement;
    details.open = true;
    const summary = details.querySelector('summary')!;
    const focus = vi.spyOn(summary, 'focus');
    details.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(details.open).toBe(false);
    expect(focus).toHaveBeenCalledOnce();
  });

  it('removes denied secondary content rather than creating a second copy', () => {
    fixture.componentInstance.showSecondary.set(false);
    fixture.detectChanges();
    expect(query('[data-testid="header-secondary"]')).toBeNull();
    expect(query('[data-testid="header-action"]')).not.toBeNull();
  });

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
