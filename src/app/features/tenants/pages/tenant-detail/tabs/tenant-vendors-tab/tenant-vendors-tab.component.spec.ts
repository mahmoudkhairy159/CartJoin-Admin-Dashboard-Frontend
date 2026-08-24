import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { TenantVendorListComponent } from '@features/tenant-vendors/pages/tenant-vendor-list/tenant-vendor-list.component';
import { TenantVendorsTabComponent } from './tenant-vendors-tab.component';

@Component({ selector: 'app-tenant-vendor-list', standalone: true, template: '' })
class TenantVendorListStubComponent {
  readonly scopedTenantId = input<number | null>(null);
  readonly scopedTenantName = input<string | null>(null);
}

describe('TenantVendorsTabComponent', () => {
  let fixture: ComponentFixture<TenantVendorsTabComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TenantVendorsTabComponent] })
      .overrideComponent(TenantVendorsTabComponent, {
        remove: { imports: [TenantVendorListComponent] },
        add: { imports: [TenantVendorListStubComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TenantVendorsTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
    fixture.componentRef.setInput('tenantName', 'Acme');
  });

  it('mounts the canonical tenant-vendor list with tenant id and name fixed', () => {
    fixture.detectChanges();
    const list = fixture.debugElement.query(By.directive(TenantVendorListStubComponent));
    expect(list.componentInstance.scopedTenantId()).toBe(7);
    expect(list.componentInstance.scopedTenantName()).toBe('Acme');
  });
});
