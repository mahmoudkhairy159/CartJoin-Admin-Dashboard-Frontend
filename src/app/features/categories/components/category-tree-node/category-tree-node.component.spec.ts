import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CategoryTreeNode } from '@domain/models/category.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { CategoryTreeNodeComponent } from './category-tree-node.component';

describe('CategoryTreeNodeComponent', () => {
  let fixture: ComponentFixture<CategoryTreeNodeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CategoryTreeNodeComponent],
      providers: [provideRouter([]), provideTranslateStub()],
    }).compileComponents();

    signInWith(['categories.show']);
  });

  it('collapses an expanded branch and clears its descendant expansion state', () => {
    fixture = TestBed.createComponent(CategoryTreeNodeComponent);
    fixture.componentRef.setInput('node', branch());
    fixture.componentRef.setInput('statusLabels', { 0: 'Inactive', 1: 'Active' });
    fixture.componentRef.setInput('expandedIds', new Set([1, 2]));
    fixture.detectChanges();

    expect(query('[role="group"]')).not.toBeNull();

    let emitted: ReadonlySet<number> | undefined;
    fixture.componentInstance.expandedIdsChange.subscribe((ids) => {
      emitted = ids;
    });

    query<HTMLButtonElement>('.category-tree-node__toggle')!.click();

    expect([...emitted!]).toEqual([]);

    fixture.componentRef.setInput('expandedIds', emitted!);
    fixture.detectChanges();
    expect(query('[role="group"]')).toBeNull();
  });

  function query<T extends HTMLElement = HTMLElement>(selector: string): T | null {
    return fixture.nativeElement.querySelector(selector) as T | null;
  }
});

function branch(): CategoryTreeNode {
  return {
    id: 1,
    parent_id: null,
    name: 'Electronics',
    slug: 'electronics',
    description: null,
    image_url: null,
    icon_url: null,
    sort_order: 1,
    tenant_id: 51,
    is_active: 1,
    updated_at: null,
    created_at: null,
    children: [
      {
        id: 2,
        parent_id: 1,
        name: 'Mobile Phones',
        slug: 'mobile-phones',
        description: null,
        image_url: null,
        icon_url: null,
        sort_order: 1,
        tenant_id: 51,
        is_active: 1,
        updated_at: null,
        created_at: null,
        children: [
          {
            id: 3,
            parent_id: 2,
            name: 'Smartphones',
            slug: 'smartphones',
            description: null,
            image_url: null,
            icon_url: null,
            sort_order: 1,
            tenant_id: 51,
            is_active: 1,
            updated_at: null,
            created_at: null,
            children: [],
          },
        ],
      },
    ],
  };
}
