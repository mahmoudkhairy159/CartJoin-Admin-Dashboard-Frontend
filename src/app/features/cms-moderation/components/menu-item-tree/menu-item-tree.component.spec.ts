import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NavigationMenuItemLinkType } from '@domain/enums/navigation-menu-item-link-type';
import { NavigationMenuItem } from '@domain/models/cms.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import {
  MenuItemTreeComponent,
  buildMenuItemTree,
  isBrokenMenuLink,
} from './menu-item-tree.component';

describe('buildMenuItemTree', () => {
  /**
   * `BaseNavigationMenuResource.php:23` guarantees the relation's order, so the
   * builder must never sort — including when `sort_order` disagrees with the
   * order the server sent.
   */
  it('preserves the server order at every depth and never re-sorts', () => {
    const tree = buildMenuItemTree([
      item({ id: 1, label: 'Shop', sort_order: 9 }),
      item({ id: 2, label: 'Sale', sort_order: 1 }),
      item({ id: 3, label: 'Shoes', parent_id: 1, sort_order: 5 }),
      item({ id: 4, label: 'Bags', parent_id: 1, sort_order: 2 }),
    ]);

    expect(tree.map((node) => node.item.label)).toEqual(['Shop', 'Sale']);
    expect(tree[0]?.children.map((node) => node.item.label)).toEqual(['Shoes', 'Bags']);
  });

  it('surfaces an item whose parent is not in the response as a root', () => {
    const tree = buildMenuItemTree([item({ id: 3, label: 'Orphan', parent_id: 99 })]);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.item.label).toBe('Orphan');
  });

  it('terminates on a parent cycle instead of recursing forever', () => {
    const tree = buildMenuItemTree([
      item({ id: 1, label: 'A', parent_id: 2 }),
      item({ id: 2, label: 'B', parent_id: 1 }),
    ]);

    // Both are promoted to roots; the important assertion is that this returns.
    expect(tree.map((node) => node.item.label).sort()).toEqual(['A', 'B']);
  });

  it('treats a self-parented item as a root', () => {
    const tree = buildMenuItemTree([item({ id: 5, label: 'Self', parent_id: 5 })]);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.children).toHaveLength(0);
  });
});

describe('isBrokenMenuLink', () => {
  it('flags a page or category item whose target could not be resolved', () => {
    expect(
      isBrokenMenuLink(
        item({ id: 1, link_type: NavigationMenuItemLinkType.CMS_PAGE, link_target: null }),
      ),
    ).toBe(true);
    expect(
      isBrokenMenuLink(
        item({ id: 2, link_type: NavigationMenuItemLinkType.CATEGORY, link_target: null }),
      ),
    ).toBe(true);
  });

  it('flags an unavailable product even if a compatibility slug still exists', () => {
    const product = item({
      id: 6,
      link_type: NavigationMenuItemLinkType.PRODUCT,
      link_target: 'linen-shirt',
      href: null,
    });

    expect(isBrokenMenuLink(product)).toBe(true);
    expect(isBrokenMenuLink({ ...product, href: '/product/linen-shirt' })).toBe(false);
  });

  it('does not flag external links or plain labels, which have no target to lose', () => {
    expect(
      isBrokenMenuLink(
        item({ id: 3, link_type: NavigationMenuItemLinkType.EXTERNAL, link_target: null }),
      ),
    ).toBe(false);
    expect(
      isBrokenMenuLink(
        item({ id: 4, link_type: NavigationMenuItemLinkType.NONE, link_target: null }),
      ),
    ).toBe(false);
  });

  it('does not flag a resolved page link', () => {
    expect(
      isBrokenMenuLink(
        item({
          id: 5,
          link_type: NavigationMenuItemLinkType.CMS_PAGE,
          link_target: 'returns-policy',
        }),
      ),
    ).toBe(false);
  });
});

describe('MenuItemTreeComponent', () => {
  let fixture: ComponentFixture<MenuItemTreeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuItemTreeComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(MenuItemTreeComponent);
  });

  function render(items: readonly NavigationMenuItem[]): HTMLElement {
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('linkTypeLabels', {
      [NavigationMenuItemLinkType.CMS_PAGE]: 'CMS page',
      [NavigationMenuItemLinkType.CATEGORY]: 'Category',
      [NavigationMenuItemLinkType.EXTERNAL]: 'External link',
      [NavigationMenuItemLinkType.NONE]: 'No link',
      [NavigationMenuItemLinkType.PRODUCT]: 'Product',
    });
    fixture.componentRef.setInput('statusLabels', { 0: 'Inactive', 1: 'Active' });
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders nested items and badges a broken link', () => {
    const host = render([
      item({ id: 1, label: 'Shop' }),
      item({
        id: 2,
        label: 'Gone',
        parent_id: 1,
        link_type: NavigationMenuItemLinkType.CMS_PAGE,
        link_target: null,
      }),
    ]);

    expect(host.querySelector('[data-testid="menu-item-tree"]')).not.toBeNull();
    expect(host.querySelectorAll('.menu-tree__children')).toHaveLength(1);
    expect(host.querySelectorAll('[data-testid="menu-tree-broken"]')).toHaveLength(1);
  });

  it('escapes a hostile label rather than interpreting it', () => {
    const host = render([item({ id: 1, label: '<img src=x onerror="alert(1)">' })]);
    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent).toContain('<img src=x onerror="alert(1)">');
  });

  it('exposes no add, edit, delete or reorder control', () => {
    const host = render([item({ id: 1, label: 'Shop' })]);
    expect(host.querySelectorAll('button')).toHaveLength(0);
    expect(host.querySelectorAll('input')).toHaveLength(0);
    expect(host.querySelector('[cdkDrag], [cdkDropList]')).toBeNull();
  });

  it('renders an empty state rather than an empty list', () => {
    const host = render([]);
    expect(host.querySelector('[data-testid="menu-tree-empty"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="menu-item-tree"]')).toBeNull();
  });
});

function item(overrides: Partial<NavigationMenuItem> & { id: number }): NavigationMenuItem {
  return {
    parent_id: null,
    label: 'Item',
    sort_order: 1,
    target: '_self',
    is_active: 1,
    link_type: NavigationMenuItemLinkType.NONE,
    link_type_label: 'No link',
    entity_type: null,
    entity_id: null,
    url: null,
    link_target: null,
    ...overrides,
  };
}
