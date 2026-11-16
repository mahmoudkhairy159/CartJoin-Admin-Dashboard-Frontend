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
      <ng-container detailHeaderSecondaryActions>
        @if (showSecondary()) {
          <button data-testid="header-secondary" type="button" [disabled]="secondaryDisabled()">
            Delete
          </button>
          <button data-testid="header-back" type="button">Back</button>
        }
      </ng-container>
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

  it('renders title, subtitle, initials and an available secondary menu', async () => {
    await fixture.whenStable();
    expect(text()).toContain('Support Agent');
    expect(text()).toContain('support@example.com');
    expect(query('.app-detail-header__avatar')?.textContent?.trim()).toBe('SA');
    expect(query('[data-testid="header-chip"]')).not.toBeNull();
    expect(query('[data-testid="header-action"]')).not.toBeNull();
    expect(query('.app-detail-header__overflow')?.hidden).toBe(false);
  });

  it('uses an icon tile when neither an image nor initials are supplied', () => {
    fixture.componentInstance.initials.set(null);
    fixture.detectChanges();

    expect(query('.app-detail-header__avatar--icon .ri-user-star-line')).not.toBeNull();
  });

  it('opens secondary actions in an overlay and preserves disabled actions', async () => {
    expect(query('[data-testid="header-secondary"]')).toBeNull();
    query('.app-detail-header__overflow > button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.querySelector('.detail-actions-menu [data-testid="header-action"]')).toBeNull();
    expect(
      document.querySelector('.detail-actions-menu [data-testid="header-secondary"]'),
    ).not.toBeNull();
    fixture.componentInstance.secondaryDisabled.set(true);
    fixture.detectChanges();
    expect(
      (document.querySelector('[data-testid="header-secondary"]') as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('closes the menu on Escape and restores trigger focus', async () => {
    const trigger = query('.app-detail-header__overflow > button')!;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const secondary = document.querySelector<HTMLElement>('[data-testid="header-secondary"]')!;
    secondary.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('navigates projected actions with arrows, Home and End', async () => {
    query('.app-detail-header__overflow > button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const first = document.querySelector<HTMLElement>('[data-testid="header-secondary"]')!;
    const last = document.querySelector<HTMLElement>('[data-testid="header-back"]')!;
    expect(document.activeElement).toBe(first);
    for (const [key, destination] of [
      ['ArrowDown', last],
      ['ArrowDown', first],
      ['End', last],
      ['Home', first],
      ['ArrowUp', last],
    ] as const) {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      expect(document.activeElement).toBe(destination);
    }
  });

  it('dismisses the overlay after selecting an action', async () => {
    const trigger = query('.app-detail-header__overflow > button')!;
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    document.querySelector<HTMLElement>('[data-testid="header-back"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('removes denied secondary content rather than creating a second copy', () => {
    fixture.componentInstance.showSecondary.set(false);
    fixture.detectChanges();
    expect(query('[data-testid="header-secondary"]')).toBeNull();
    expect(query('.app-detail-header__overflow')?.hidden).toBe(true);
    expect(query('[data-testid="header-action"]')).not.toBeNull();
  });

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
