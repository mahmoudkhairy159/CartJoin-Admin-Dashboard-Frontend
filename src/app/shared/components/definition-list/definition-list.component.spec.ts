import { TestBed } from '@angular/core/testing';
import { DefinitionListComponent } from './definition-list.component';

describe('DefinitionListComponent', () => {
  it('preserves zero and empty values while replacing only absent data', () => {
    const fixture = TestBed.createComponent(DefinitionListComponent);
    fixture.componentRef.setInput('rows', [
      { label: 'Count', value: 0 },
      { label: 'Missing', value: null },
      { label: 'Code', value: 'ABC', direction: 'ltr' },
    ]);
    fixture.detectChanges();
    const values = fixture.nativeElement.querySelectorAll('dd');
    expect(values[0].textContent).toBe('0');
    expect(values[1].textContent).toBe('—');
    expect(values[2].querySelector('bdi').getAttribute('dir')).toBe('ltr');
    expect(fixture.nativeElement.querySelectorAll('dt').length).toBe(3);
  });
});
