import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { CardListComponent } from './card-list.component';
import { CardListItemDirective } from './card-list-item.directive';

interface Item {
  id: number;
  name: string;
}

@Component({
  imports: [CardListComponent, CardListItemDirective],
  template: `
    <app-card-list
      [title]="title"
      [items]="items"
      [emptyIcon]="emptyIcon"
      [emptyTitle]="emptyTitle"
      [emptyDescription]="emptyDescription"
      [hint]="hint"
    >
      <ng-template cardListItem let-item>
        <span class="item-body">{{ item.name }}</span>
      </ng-template>
    </app-card-list>
  `,
})
class Host {
  title = 'Tenants';
  items: readonly Item[] = [
    { id: 1, name: 'Acme' },
    { id: 2, name: 'Beta' },
  ];
  emptyIcon = 'ri-store-2-line';
  emptyTitle = 'Nothing here';
  emptyDescription: string | null = 'Add one to get started.';
  hint: string | null = 'Read-only roster.';
}

describe('CardListComponent', () => {
  function renderHost(): { nativeElement: HTMLElement; host: Host } {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return {
      nativeElement: fixture.nativeElement as HTMLElement,
      host: fixture.componentInstance,
    };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Host] });
  });

  it('renders the entity-card header with a count and one card per item', () => {
    const { nativeElement } = renderHost();

    expect(nativeElement.querySelector('h5')?.textContent).toContain('Tenants');
    expect(nativeElement.querySelector('h5')?.textContent).toContain('(2)');
    expect(nativeElement.querySelectorAll('li.app-card-list__item').length).toBe(2);
    expect(nativeElement.querySelectorAll('.item-body').length).toBe(2);
  });

  it('hides the count and renders the empty state when there are no items', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.items = [];
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h5')?.textContent).not.toContain('(');
    expect(element.querySelector('app-empty-state')).not.toBeNull();
    expect(element.textContent).toContain('Nothing here');
    expect(element.textContent).toContain('Add one to get started.');
    expect(element.querySelector('li.app-card-list__item')).toBeNull();
  });

  it('renders the hint only when there are items', () => {
    const { nativeElement } = renderHost();
    expect(nativeElement.querySelector('.app-card-list__hint')?.textContent).toContain(
      'Read-only roster.',
    );
  });

  it('omits the hint on the empty state', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.items = [];
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.app-card-list__hint')).toBeNull();
  });

  it('keys rows by the item id when present, index otherwise', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const component = fixture.debugElement.query(
      (node) => node.componentInstance instanceof CardListComponent,
    ).componentInstance as CardListComponent;

    expect(component.itemIndex(0, { id: 9, name: 'x' })).toBe(9);
    expect(component.itemIndex(3, { name: 'no id' })).toBe(3);
  });
});
