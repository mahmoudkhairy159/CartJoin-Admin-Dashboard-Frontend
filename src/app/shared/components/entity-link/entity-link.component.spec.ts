import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { PermissionService } from '@core/authorization/permission.service';
import { EntityLinkComponent } from './entity-link.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import {
  ENTITY_DESTINATIONS,
  EntityType,
  entityCommands,
  auditEntityType,
} from '@shared/utils/entity-destinations';

@Component({
  imports: [EntityLinkComponent],
  template: `<app-entity-link [type]="type" [id]="id" [name]="name" [surface]="surface"
    ><bdi>Projected</bdi></app-entity-link
  >`,
})
class Host {
  type: EntityType = 'tenant';
  surface: 'default' | 'primary' = 'default';
  id: number | null = 42;
  name: string | null | undefined = undefined;
}

@Component({
  imports: [EntityLinkComponent, UserInfoComponent],
  template: `<app-entity-link type="user" [id]="7"
    ><app-user-info name="Omar Salah" subtitle="omar" imageUrl="avatar.png"
  /></app-entity-link>`,
})
class RichHost {}

@Component({
  imports: [EntityLinkComponent],
  template: `<app-entity-link type="tenant" [id]="42" [name]="name()"
    ><bdi>Projected</bdi></app-entity-link
  >`,
})
class SignalHost {
  readonly name = signal<string | null | undefined>(undefined);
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
  it.each([null, '', '#42'])(
    'keeps the unresolved reference %s quiet until its name arrives',
    async (name) => {
      const fixture = TestBed.createComponent(SignalHost);
      fixture.componentInstance.name.set(name);
      fixture.detectChanges();
      const link = fixture.nativeElement.querySelector('app-entity-link');
      expect(link.classList.contains('app-entity-link--unnamed')).toBe(true);
      expect(link.textContent.trim()).toBe('#42');
      fixture.componentInstance.name.set('Northwind');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(link.classList.contains('app-entity-link--unnamed')).toBe(false);
      expect(link.textContent).toContain('Northwind');
    },
  );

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
  it('renders the shared readable name label inside the anchor when a name is bound', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentRef.instance.name = 'Acme Corp';
    fixture.detectChanges();
    const anchor = fixture.nativeElement.querySelector('a');
    expect(anchor.getAttribute('href')).toBe('/tenants/42');
    expect(anchor.textContent).toContain('Acme Corp');
    expect(anchor.textContent).not.toContain('#42');
    expect(anchor.querySelector('.app-entity-label__id')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Projected');
  });
  it('falls back to the muted #id when a bound name is null', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentRef.instance.name = null;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a').textContent?.trim()).toBe('#42');
    expect(fixture.nativeElement.querySelector('.app-entity-label__id')).toBeTruthy();
  });
  it('uses the dedicated link style and exposes the untruncated bilingual label as a tooltip', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.name = '??? ?????? ?????? Long tenant name';
    fixture.detectChanges();
    await fixture.whenStable();
    const anchor = fixture.nativeElement.querySelector('a');
    expect(anchor.classList.contains('app-entity-link')).toBe(true);
    expect(anchor.classList.contains('main-color')).toBe(false);
    const label = anchor.querySelector('.app-entity-link__label');
    expect(label.getAttribute('dir')).toBeNull();
    expect(label.querySelector('bdi')?.getAttribute('dir')).toBe('auto');
    const tooltip = fixture.debugElement.query(By.directive(MatTooltip)).injector.get(MatTooltip);
    expect(tooltip.message).toContain('??? ?????? ?????? Long tenant name');
    expect(tooltip.message).toContain('#42');
  });

  it('lets rich projected content (avatar + name) inherit the document direction', async () => {
    const fixture = TestBed.createComponent(RichHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('app-entity-link');
    const label = host.querySelector('.app-entity-link__label');
    // dir="auto" here would flip the whole media row to LTR for a Latin name
    // in Arabic and move the avatar after the name.
    expect(label.hasAttribute('dir')).toBe(false);
    expect(host.classList.contains('app-entity-link--rich')).toBe(true);
    // The name itself stays bidi-isolated inside the row.
    expect(label.querySelector('.app-media-cell__name').getAttribute('dir')).toBe('auto');
    expect(label.querySelector('.app-media-cell__media img')).not.toBeNull();
  });

  it('isolates plain projected labels inline while the wrapper inherits direction', async () => {
    const fixture = TestBed.createComponent(SignalHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('app-entity-link');
    const label = host.querySelector('.app-entity-link__label');
    expect(label.getAttribute('dir')).toBeNull();
    expect(label.querySelector('bdi')?.getAttribute('dir')).toBe('auto');
    expect(host.classList.contains('app-entity-link--rich')).toBe(false);
  });

  it('exposes projected labels in tooltips and updates them after the name changes', async () => {
    // Signal-backed host: plain-field mutation is not re-read under OnPush/zoneless.
    const fixture = TestBed.createComponent(SignalHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const tooltip = fixture.debugElement.query(By.directive(MatTooltip)).injector.get(MatTooltip);
    expect(tooltip.message).toBe('Projected');
    fixture.componentInstance.name.set('Updated name');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Updated name');
    expect(tooltip.message).toContain('Updated name');
    expect(tooltip.message).toContain('#42');
  });

  it('preserves every registered destination and uses readable non-link fallbacks when denied', () => {
    for (const type of Object.keys(ENTITY_DESTINATIONS) as EntityType[]) {
      allowed = true;
      const fixture = TestBed.createComponent(Host);
      fixture.componentInstance.type = type;
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe(
        `${ENTITY_DESTINATIONS[type].path[0]}/42`,
      );
      fixture.destroy();
      allowed = false;
      const denied = TestBed.createComponent(Host);
      denied.componentInstance.type = type;
      denied.detectChanges();
      expect(denied.nativeElement.querySelector('a')).toBeNull();
      expect(
        denied.nativeElement.querySelector('.app-entity-link__fallback').textContent,
      ).toContain('Projected');
      denied.destroy();
    }
  });

  it('supports readable links and permission fallbacks on filled primary surfaces', () => {
    allowed = false;
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.surface = 'primary';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-entity-link').classList).toContain(
      'app-entity-link--on-primary',
    );
    expect(fixture.nativeElement.querySelector('.app-entity-link__fallback').textContent).toContain(
      'Projected',
    );
  });

  it('never creates broken links for absent or invalid identifiers', () => {
    for (const id of [null, undefined, 0, -1, NaN, 1.5, Infinity])
      expect(entityCommands('tenant', id)).toBeNull();
    expect(entityCommands('country', 3)).toEqual(['/geo/countries', 3]);
    expect(auditEntityType('tenant_admin')).toBe('tenant-admin');
    expect(auditEntityType('unknown_model')).toBeNull();
  });
});
