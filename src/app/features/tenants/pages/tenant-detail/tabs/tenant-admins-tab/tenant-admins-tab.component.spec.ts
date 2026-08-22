import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { TenantAdminListComponent } from '@features/tenant-admins/pages/tenant-admin-list/tenant-admin-list.component';
import { TenantAdminsTabComponent } from './tenant-admins-tab.component';

@Component({ selector: 'app-tenant-admin-list', standalone: true, template: '' })
class TenantAdminListStubComponent {
  readonly scopedTenantId = input<number | null>(null);
}

describe('TenantAdminsTabComponent', () => {
  let fixture: ComponentFixture<TenantAdminsTabComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TenantAdminsTabComponent] })
      .overrideComponent(TenantAdminsTabComponent, {
        remove: { imports: [TenantAdminListComponent] },
        add: { imports: [TenantAdminListStubComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TenantAdminsTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
  });

  it('mounts the canonical list with the viewed tenant fixed', () => {
    fixture.detectChanges();

    const list = fixture.debugElement.query(By.directive(TenantAdminListStubComponent));
    expect(list.componentInstance.scopedTenantId()).toBe(7);
  });
});
