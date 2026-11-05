import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { EntityLinkComponent } from './entity-link.component';
import { EntityType, entityCommands, auditEntityType } from '@shared/utils/entity-destinations';

@Component({
  imports: [EntityLinkComponent],
  template: `<app-entity-link [type]="type" [id]="id" [name]="name"
    ><bdi>Projected</bdi></app-entity-link
  >`,
})
class Host {
  type: EntityType = 'tenant';
  id: number | null = 42;
  name: string | null | undefined = undefined;
}

describe('EntityLinkComponent', () => {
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
  it('renders a real anchor with the model id and preserves bidi content', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/tenants/42');
    expect(fixture.nativeElement.querySelector('a bdi').textContent).toBe('Projected');
  });
  it('keeps text readable without a link when permission is missing', () => {
    allowed = false;
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Projected');
  });
  it('renders the shared name+ID label inside the anchor when a name is bound', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentRef.instance.name = 'Acme Corp';
    fixture.detectChanges();
    const anchor = fixture.nativeElement.querySelector('a');
    expect(anchor.getAttribute('href')).toBe('/tenants/42');
    expect(anchor.textContent).toContain('Acme Corp');
    expect(anchor.textContent).toContain('#42');
    expect(anchor.querySelector('.app-entity-label__id')).toBeTruthy();
    expect(fixture.nativeElement.textContent).not.toContain('Projected');
  });
  it('falls back to the muted #id when a bound name is null', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentRef.instance.name = null;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a').textContent?.trim()).toBe('#42');
    expect(fixture.nativeElement.querySelector('.app-entity-label__id')).toBeTruthy();
  });
  it('never creates broken links for absent or invalid identifiers', () => {
    for (const id of [null, undefined, 0, -1, NaN, 1.5, Infinity])
      expect(entityCommands('tenant', id)).toBeNull();
    expect(entityCommands('country', 3)).toEqual(['/geo/countries', 3]);
    expect(auditEntityType('tenant_admin')).toBe('tenant-admin');
    expect(auditEntityType('unknown_model')).toBeNull();
  });
});
