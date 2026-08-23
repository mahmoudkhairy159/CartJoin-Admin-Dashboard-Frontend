import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { TaxListComponent } from '@features/taxes/pages/tax-list/tax-list.component';
import { TenantTaxesTabComponent } from './tenant-taxes-tab.component';

@Component({ selector: 'app-tax-list', standalone: true, template: '' })
class TaxListStubComponent {
  readonly scopedTenantId = input<number | null>(null);
}

describe('TenantTaxesTabComponent', () => {
  let fixture: ComponentFixture<TenantTaxesTabComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TenantTaxesTabComponent] })
      .overrideComponent(TenantTaxesTabComponent, {
        remove: { imports: [TaxListComponent] },
        add: { imports: [TaxListStubComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TenantTaxesTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
  });

  it('mounts the canonical tax list with the viewed tenant fixed', () => {
    fixture.detectChanges();

    const list = fixture.debugElement.query(By.directive(TaxListStubComponent));
    expect(list.componentInstance.scopedTenantId()).toBe(7);
  });

  it('updates the canonical tax list scope when the viewed tenant changes', () => {
    fixture.detectChanges();
    const first = fixture.debugElement.query(By.directive(TaxListStubComponent)).componentInstance;

    fixture.componentRef.setInput('tenantId', 8);
    fixture.detectChanges();
    const second = fixture.debugElement.query(By.directive(TaxListStubComponent)).componentInstance;

    expect(second.scopedTenantId()).toBe(8);
    expect(second).toBe(first);
  });
});
