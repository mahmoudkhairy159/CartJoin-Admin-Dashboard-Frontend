import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';

import { RolePermissionType } from '@domain/enums/role-permission-type';
import { adminWithPermissions, roleWith, signInWith } from '../../../testing/session.stub';
import { provideTranslateStub } from '../../../testing/translate.stub';
import { NavSearchComponent } from './nav-search.component';

describe('NavSearchComponent', () => {
  let fixture: ComponentFixture<NavSearchComponent>;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NavSearchComponent],
      providers: [provideRouter([]), provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    // A role that grants everything (permission_type ALL) so every nav link is visible.
    const session = signInWith([]);
    session.setAdmin({
      ...adminWithPermissions([]),
      role: { ...roleWith([]), permission_type: RolePermissionType.ALL, permissions: null },
    });

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(NavSearchComponent);
    await fixture.whenStable();
  });

  it('renders no hits until the operator types', () => {
    expect(fixture.componentInstance.hits()).toEqual([]);
  });

  it('matches nav links by their (translated) label, capped at eight hits', () => {
    // The translate stub echoes keys, so labels read as `nav.admins` etc.
    fixture.componentInstance.query.set('admins');
    const hits = fixture.componentInstance.hits();

    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((hit) => hit.text.toLowerCase().includes('admins'))).toBe(true);
    expect(hits.length).toBeLessThanOrEqual(8);
  });

  it('navigates to the first hit on submit and clears the query', async () => {
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.componentInstance.query.set('admins');
    const route = fixture.componentInstance.hits()[0]!.route;

    fixture.debugElement
      .query(By.css('form'))
      .triggerEventHandler('submit', { preventDefault: () => undefined });

    expect(navigate).toHaveBeenCalledWith(route);
    expect(fixture.componentInstance.query()).toBe('');
  });

  it('focuses the input on "/" unless a field already has focus', () => {
    const input = fixture.debugElement.query(By.css('input')).nativeElement as HTMLInputElement;
    const focus = vi.spyOn(input, 'focus');

    fixture.componentInstance.onSlash({
      target: document.body,
      preventDefault: () => undefined,
    } as unknown as KeyboardEvent);
    expect(focus).toHaveBeenCalledTimes(1);

    fixture.componentInstance.onSlash({
      target: document.createElement('textarea'),
      preventDefault: () => undefined,
    } as unknown as KeyboardEvent);
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
