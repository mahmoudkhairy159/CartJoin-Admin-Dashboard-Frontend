import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { EntityLinkComponent } from './entity-link.component';
import { EntityType, entityCommands, auditEntityType } from '@shared/utils/entity-destinations';

@Component({
  imports: [EntityLinkComponent],
  template: `<app-entity-link [type]="type" [id]="id"><bdi>Acme</bdi></app-entity-link>`,
})
class Host {
  type: EntityType = 'tenant';
  id: number | null = 42;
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
    expect(fixture.nativeElement.querySelector('a bdi').textContent).toBe('Acme');
  });
  it('keeps text readable without a link when permission is missing', () => {
    allowed = false;
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Acme');
  });
  it('never creates broken links for absent or invalid identifiers', () => {
    for (const id of [null, undefined, 0, -1, NaN, 1.5, Infinity])
      expect(entityCommands('tenant', id)).toBeNull();
    expect(entityCommands('country', 3)).toEqual(['/geo/countries', 3]);
    expect(auditEntityType('tenant_admin')).toBe('tenant-admin');
    expect(auditEntityType('unknown_model')).toBeNull();
  });
});
