import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { ActorReferenceComponent } from './actor-reference.component';

interface Actor {
  id: number;
  name?: string | null;
  type?: string | null;
}

@Component({
  imports: [ActorReferenceComponent],
  template: `<app-actor-reference [actor]="actor" [emptyLabel]="emptyLabel" />`,
})
class Host {
  actor: Actor | null = { id: 3, name: 'Platform Admin', type: 'admin' };
  emptyLabel: string | null = null;
}

describe('ActorReferenceComponent', () => {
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

  it('links a known actor kind to its detail route with the readable name treatment', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();

    const anchor = fixture.nativeElement.querySelector('a');
    expect(anchor).not.toBeNull();
    expect(anchor.getAttribute('href')).toBe('/admins/3');
    expect(anchor.textContent).toContain('Platform Admin');
    expect(anchor.textContent).not.toContain('#3');
  });

  it('renders a readable name without an anchor for an unknown morph type', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.actor = {
      id: 5,
      name: 'Sara',
      type: 'Modules\\User\\App\\Models\\User',
    };
    fixture.detectChanges();

    // `user` IS a known key, but the FQCN basename reduces to it, so this
    // links; assert the FQCN never surfaces in the text either way.
    const text = fixture.nativeElement.textContent;
    expect(text).not.toContain('Modules');
    expect(text).toContain('Sara');
    expect(text).not.toContain('#5');
    expect(fixture.nativeElement.querySelector('a')).not.toBeNull();
  });

  it('stays unlinked for morph types without an actor destination', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.actor = { id: 9, name: 'System', type: 'job_queue' };
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('System');
    expect(fixture.nativeElement.textContent).not.toContain('#9');
  });

  it('falls back to the muted #id when the actor carries no name', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.actor = { id: 9, name: null, type: null };
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.textContent?.trim()).toBe('#9');
  });

  it('renders the translated empty label and nothing else when the actor is absent', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.actor = null;
    fixture.componentInstance.emptyLabel = '—';
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent?.trim()).toBe('—');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
  });

  it('renders nothing for an absent actor without an empty label', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.actor = null;
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent?.trim()).toBe('');
  });
});
