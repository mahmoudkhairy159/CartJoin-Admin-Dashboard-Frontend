import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { TenantRoleListComponent } from '@features/tenant-roles/pages/tenant-role-list/tenant-role-list.component';
import { TenantRolesTabComponent } from './tenant-roles-tab.component';

@Component({ selector: 'app-tenant-role-list', standalone: true, template: '' })
class TenantRoleListStubComponent {
  readonly scopedTenantId = input<number | null>(null);
  readonly scopedTenantName = input<string | null>(null);
}

describe('TenantRolesTabComponent', () => {
  let fixture: ComponentFixture<TenantRolesTabComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TenantRolesTabComponent] })
      .overrideComponent(TenantRolesTabComponent, {
        remove: { imports: [TenantRoleListComponent] },
        add: { imports: [TenantRoleListStubComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TenantRolesTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
    fixture.componentRef.setInput('tenantName', 'Acme');
  });

  it('mounts the canonical role list with tenant id and name fixed', () => {
    fixture.detectChanges();
    const list = fixture.debugElement.query(By.directive(TenantRoleListStubComponent));
    expect(list.componentInstance.scopedTenantId()).toBe(7);
    expect(list.componentInstance.scopedTenantName()).toBe('Acme');
  });
});
