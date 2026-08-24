import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { VendorAdminListComponent } from '@features/vendor-admins/pages/vendor-admin-list/vendor-admin-list.component';
import { VendorAdminsTabComponent } from './vendor-admins-tab.component';

@Component({ selector: 'app-vendor-admin-list', standalone: true, template: '' })
class VendorAdminListStubComponent {
  readonly scopedVendorId = input<number | null>(null);
}

describe('VendorAdminsTabComponent', () => {
  let fixture: ComponentFixture<VendorAdminsTabComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [VendorAdminsTabComponent] })
      .overrideComponent(VendorAdminsTabComponent, {
        remove: { imports: [VendorAdminListComponent] },
        add: { imports: [VendorAdminListStubComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(VendorAdminsTabComponent);
    fixture.componentRef.setInput('vendorId', 7);
  });

  it('mounts the canonical list with the surrounding vendor fixed', () => {
    fixture.detectChanges();

    const list = fixture.debugElement.query(By.directive(VendorAdminListStubComponent));
    expect(list.componentInstance.scopedVendorId()).toBe(7);
  });

  it('re-scopes when the surrounding vendor changes', () => {
    fixture.detectChanges();
    fixture.componentRef.setInput('vendorId', 8);
    fixture.detectChanges();

    const list = fixture.debugElement.query(By.directive(VendorAdminListStubComponent));
    expect(list.componentInstance.scopedVendorId()).toBe(8);
  });
});
