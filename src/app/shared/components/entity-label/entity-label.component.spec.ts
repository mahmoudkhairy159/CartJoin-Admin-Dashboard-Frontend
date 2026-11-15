import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EntityLabelComponent } from './entity-label.component';

@Component({
  imports: [EntityLabelComponent],
  template: `<app-entity-label [name]="name" [id]="id" />`,
})
class Host {
  name: string | null | undefined = 'Acme Corp';
  id: number | null | undefined = 42;
}

describe('EntityLabelComponent', () => {
  function render(): HTMLElement {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders the name as primary text with the id as muted secondary reference', () => {
    const element = render();
    expect(element.textContent).toContain('Acme Corp');
    expect(element.textContent).toContain('·');
    expect(element.textContent).toContain('#42');
    expect(element.querySelector('.app-entity-label__id')).toBeTruthy();
  });

  it('renders an id-shaped placeholder once, as a muted reference', () => {
    const host = TestBed.createComponent(Host);
    host.componentInstance.name = '#42';
    host.detectChanges();
    expect(host.nativeElement.textContent.trim()).toBe('#42');
    expect(host.nativeElement.querySelector('.app-entity-label__id')).not.toBeNull();
  });

  it('degrades to the muted #id alone when no name is available', () => {
    const host = TestBed.createComponent(Host);
    host.componentRef.instance.name = null;
    host.detectChanges();
    expect(host.nativeElement.textContent?.trim()).toBe('#42');
    expect(host.nativeElement.querySelector('.app-entity-label__id')).toBeTruthy();
  });

  it('renders the name without an id reference when the id is missing or invalid', () => {
    for (const invalid of [null, undefined, 0, -1, 1.5, NaN]) {
      const fixture = TestBed.createComponent(Host);
      fixture.componentRef.instance.name = 'Acme Corp';
      fixture.componentRef.instance.id = invalid;
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Acme Corp');
      expect(fixture.nativeElement.querySelector('.app-entity-label__id')).toBeNull();
    }
  });

  it('renders nothing when there is neither a name nor a valid id', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentRef.instance.name = null;
    fixture.componentRef.instance.id = null;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent?.trim()).toBe('');
  });
});
