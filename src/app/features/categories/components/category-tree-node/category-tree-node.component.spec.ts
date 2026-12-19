import { of } from 'rxjs';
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

  it('loads a bounded child page only when a branch expands', () => {
    fixture = TestBed.createComponent(CategoryTreeNodeComponent);
    fixture.componentRef.setInput('node', branch());
    fixture.componentRef.setInput('statusLabels', { 0: 'Inactive', 1: 'Active' });
    const branchSource = vi.fn(() =>
      of({
        items: [{ ...branch(), id: 2, parent_id: 1, name: 'Mobile Phones', children_count: 0 }],
        pagination: { total: 26, per_page: 20, current_page: 1, last_page: 2, from: 1, to: 20 },
      }),
    );
    fixture.componentRef.setInput('branchSource', branchSource);
    fixture.componentRef.setInput('expandedIds', new Set());
    fixture.detectChanges();

    expect(branchSource).not.toHaveBeenCalled();

    let emitted: ReadonlySet<number> | undefined;
    fixture.componentInstance.expandedIdsChange.subscribe((ids) => {
      emitted = ids;
    });

    query<HTMLButtonElement>('.category-tree-node__toggle')!.click();

    expect([...emitted!]).toEqual([1]);
    expect(branchSource).toHaveBeenCalledExactlyOnceWith(1, { page: 1, per_page: 20 });

    fixture.componentRef.setInput('expandedIds', emitted!);
    fixture.detectChanges();
    expect(query('[role="group"]')).not.toBeNull();
    expect(query('app-paginator')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Mobile Phones');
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
    children_count: 26,
  };
}
