import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HasPermissionDirective } from './has-permission.directive';
import { SessionStore } from '@core/auth/session.store';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';

@Component({
  standalone: true,
  imports: [HasPermissionDirective],
  template: `<p *appHasPermission="'dashboard.show'">Allowed</p>`,
})
class HostComponent {}

describe('HasPermissionDirective', () => {
  it('renders only when the session role grants the key', () => {
    const fixture = TestBed.configureTestingModule({ imports: [HostComponent] }).createComponent(
      HostComponent,
    );
    const session = TestBed.inject(SessionStore);

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Allowed');

    session.setAdmin(admin());
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Allowed');
  });
});

function admin(): Administrator {
  return {
    id: 1,
    email: 'admin@example.com',
    username: 'admin01',
    phone: '+201001001001',
    birth_date: null,
    name: 'Admin User',
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-15',
    updated_at: '2026-08-15',
    role: {
      id: 1,
      name: 'All',
      description: null,
      permission_type: RolePermissionType.ALL,
      permissions: null,
    },
  };
}
