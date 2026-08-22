import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { TenantBranchListComponent } from '@features/tenant-branches/pages/tenant-branch-list/tenant-branch-list.component';
import { TenantBranchesTabComponent } from './tenant-branches-tab.component';

@Component({ selector: 'app-tenant-branch-list', standalone: true, template: '' })
class TenantBranchListStubComponent {
  readonly scopedTenantId = input<number | null>(null);
}

describe('TenantBranchesTabComponent', () => {
  let fixture: ComponentFixture<TenantBranchesTabComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TenantBranchesTabComponent] })
      .overrideComponent(TenantBranchesTabComponent, {
        remove: { imports: [TenantBranchListComponent] },
        add: { imports: [TenantBranchListStubComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TenantBranchesTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
  });

  it('mounts the canonical list with the viewed tenant fixed', () => {
    fixture.detectChanges();

    const list = fixture.debugElement.query(By.directive(TenantBranchListStubComponent));
    expect(list.componentInstance.scopedTenantId()).toBe(7);
  });

  it('updates the canonical list scope when the viewed tenant changes', () => {
    fixture.detectChanges();
    const first = fixture.debugElement.query(
      By.directive(TenantBranchListStubComponent),
    ).componentInstance;

    fixture.componentRef.setInput('tenantId', 8);
    fixture.detectChanges();
    const second = fixture.debugElement.query(
      By.directive(TenantBranchListStubComponent),
    ).componentInstance;

    expect(second.scopedTenantId()).toBe(8);
    expect(second).toBe(first);
  });
});
