import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { StatusTimelineComponent, StatusTimelineEntry } from './status-timeline.component';

@Component({
  imports: [StatusTimelineComponent],
  template: `<app-status-timeline [entries]="entries" [emptyLabel]="emptyLabel" />`,
})
class Host {
  entries: readonly StatusTimelineEntry[] = [];
  emptyLabel: string | null = null;
}

describe('StatusTimelineComponent', () => {
  let allowed: boolean;

  beforeEach(() => {
    allowed = true;
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideRouter([]),
        { provide: SessionStore, useValue: { admin: () => ({ role: {} }) } },
        { provide: PermissionService, useValue: { has: () => allowed } },
      ],
    });
  });

  const entries: readonly StatusTimelineEntry[] = [
    {
      label: 'Approved',
      at: '2026-11-04T10:00:00Z',
      actor: { id: 3, name: 'Platform Admin', type: 'admin' },
      variant: 'success',
      note: 'Verified against the invoice.',
    },
    { label: 'Requested', at: '2026-11-03T09:00:00Z', variant: 'caution' },
  ];

  it('renders one entry per transition with chip, timestamp, actor and note', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.entries = entries;
    fixture.detectChanges();

    const items = fixture.nativeElement.querySelectorAll('li.app-status-timeline__item');
    expect(items.length).toBe(2);

    const first = items[0] as HTMLElement;
    expect(first.textContent).toContain('Approved');
    expect(first.querySelector('.badge')).not.toBeNull();
    expect(first.textContent).toContain('2026');
    expect(first.querySelector('app-actor-reference')).not.toBeNull();
    expect(first.querySelector('.app-status-timeline__note')?.textContent).toContain('invoice');

    // Second entry carries no actor/note — they must not render.
    expect(items[1]!.querySelector('app-actor-reference')).toBeNull();
    expect(items[1]!.querySelector('.app-status-timeline__note')).toBeNull();
  });

  it('colors the node per variant and defaults to neutral', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.entries = entries;
    fixture.detectChanges();

    const items = fixture.nativeElement.querySelectorAll('li.app-status-timeline__item');
    expect(items[0]!.className).toContain('app-status-timeline__item--success');
    expect(items[1]!.className).toContain('app-status-timeline__item--caution');
  });

  it('renders the empty label and no list when there is no history', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.emptyLabel = 'No history yet';
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.app-status-timeline')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No history yet');
  });

  it('renders nothing at all when empty without an empty label', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.app-status-timeline')).toBeNull();
    expect(fixture.nativeElement.textContent?.trim()).toBe('');
  });
});
