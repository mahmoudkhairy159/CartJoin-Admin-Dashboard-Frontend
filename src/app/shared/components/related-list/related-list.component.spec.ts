import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RELATED_LIST_SCOPE, RelatedListTab } from '@shared/utils/related-list';
import { ADMIN_PERMISSIONS } from '@features/admins/admins.permissions';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { RelatedListComponent } from './related-list.component';

@Component({ template: '<span>{{ scope["tenantId"] }}</span>' })
class ScopedList {
  readonly scope = inject(RELATED_LIST_SCOPE);
}

describe('RelatedListComponent', () => {
  it('recreates the embedded list with the current parent scope', async () => {
    TestBed.configureTestingModule({
      imports: [RelatedListComponent],
      providers: [provideTranslateStub()],
    });
    const fixture = TestBed.createComponent(RelatedListComponent);
    const tab = (id: number): RelatedListTab => ({
      id: 'admins',
      labelKey: 'Admins',
      icon: 'ri-team-line',
      permission: ADMIN_PERMISSIONS.show,
      filters: {},
      scope: { tenantId: id },
      load: async () => ScopedList,
    });
    fixture.componentRef.setInput('tab', tab(42));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('42');
    fixture.componentRef.setInput('tab', tab(99));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('99');
  });
});
