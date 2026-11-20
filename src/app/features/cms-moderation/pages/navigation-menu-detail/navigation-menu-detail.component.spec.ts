import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { NavigationMenuItemLinkType } from '@domain/enums/navigation-menu-item-link-type';
import { NavigationMenu } from '@domain/models/cms.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { NavigationMenusApiService } from '../../services/navigation-menus-api.service';
import { NavigationMenuDetailComponent } from './navigation-menu-detail.component';

describe('NavigationMenuDetailComponent', () => {
  let fixture: ComponentFixture<NavigationMenuDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn>; moderate: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };

  async function configure(record: NavigationMenu | { error: { statusCode: number } } = menuRow()) {
    api = {
      show: vi.fn(() =>
        'error' in record ? throwError(() => record.error) : of(record as NavigationMenu),
      ),
      moderate: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of('Policy review') })) };

    await TestBed.configureTestingModule({
      imports: [NavigationMenuDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: NavigationMenusApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(emptyPage()) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '4' })),
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    }).compileComponents();

    signInWith(['navigation-menus.show', 'navigation-menus.moderate']);
    const created = TestBed.createComponent(NavigationMenuDetailComponent);
    created.detectChanges();
    return created;
  }

  beforeEach(async () => {
    fixture = await configure();
  });

  it('renders no edit, delete, reorder or item-CRUD control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href$="/edit"]')).toBeNull();
    expect(host.querySelector('form')).toBeNull();
    expect(host.querySelector('[cdkDropList]')).toBeNull();

    const text = host.textContent ?? '';
    [
      'cms.menus.actions.edit',
      'cms.menus.actions.delete',
      'cms.menus.actions.addItem',
      'cms.menus.actions.reorder',
    ].forEach((fragment) => expect(text).not.toContain(fragment));
  });

  it('opens on Overview and adds one tab per stored locale', () => {
    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual([
      'overview',
      'locale-en',
      'locale-ar',
    ]);
  });

  it('renders the non-active-locale name with the content locale direction', () => {
    expect(fixture.componentInstance.field('ar', 'name')).toBe('القائمة الرئيسية');
    expect(fixture.componentInstance.direction('ar')).toBe('rtl');
  });

  /**
   * Constraint 5: on a *detail* payload `resolveItemTargets()` has run, so a
   * null target on a page/category item is a genuine broken link.
   */
  it('counts and badges broken internal links', () => {
    expect(fixture.componentInstance.brokenLinkCount()).toBe(1);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="menu-tree-broken"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="cms-menu-broken-notice"]')).not.toBeNull();
  });

  it('renders the item tree in the server order', () => {
    const labels = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.menu-tree__label')]
      .map((node) => node.textContent?.trim())
      .filter(Boolean);
    expect(labels).toEqual(['Shop', 'Deleted page', 'Docs']);
  });

  it('moderates behind a confirm dialog and re-fetches rather than flipping is_active', async () => {
    await fixture.whenStable();
    const before = api.show.mock.calls.length;

    fixture.componentInstance.confirmModerate(menuRow());

    expect(dialog.open.mock.calls[0]![1].data.release).toBe(false);
    expect(api.moderate).toHaveBeenCalledWith(4, 'Policy review');
    expect(api.show.mock.calls.length).toBe(before + 1);
    expect(fixture.componentInstance.record()?.is_active).toBe(1);
  });

  it('renders a not-found state for a 404', async () => {
    TestBed.resetTestingModule();
    const missing = await configure({ error: { statusCode: 404 } });
    expect(missing.componentInstance.status()).toBe('not-found');
  });
});

function emptyPage() {
  return {
    items: [],
    pagination: { total: 0, per_page: 10, current_page: 1, last_page: 1, from: null, to: null },
  };
}

function menuRow(): NavigationMenu {
  return {
    id: 4,
    tenant_id: 3,
    location: 'header',
    is_active: 1,
    name: 'Main menu',
    slug: 'main-menu',
    items: [
      {
        id: 9,
        parent_id: null,
        label: 'Shop',
        sort_order: 1,
        target: '_self',
        is_active: 1,
        link_type: NavigationMenuItemLinkType.CMS_PAGE,
        link_type_label: 'CMS page',
        entity_type: 1,
        entity_id: 12,
        url: null,
        link_target: 'returns-policy',
      },
      {
        id: 10,
        parent_id: 9,
        label: 'Deleted page',
        sort_order: 2,
        target: '_self',
        is_active: 1,
        link_type: NavigationMenuItemLinkType.CMS_PAGE,
        link_type_label: 'CMS page',
        entity_type: 1,
        entity_id: 404,
        url: null,
        // Resolved on show; null here means the linked page is gone.
        link_target: null,
      },
      {
        id: 11,
        parent_id: null,
        label: 'Docs',
        sort_order: 3,
        target: '_blank',
        is_active: 0,
        link_type: NavigationMenuItemLinkType.EXTERNAL,
        link_type_label: 'External link',
        entity_type: null,
        entity_id: null,
        url: 'https://example.test/docs',
        link_target: 'https://example.test/docs',
      },
    ],
    translations: {
      en: { name: 'Main menu', slug: 'main-menu' },
      ar: { name: 'القائمة الرئيسية', slug: 'main-menu' },
    },
    created_at: '2026-06-20T10:00:00+00:00',
    updated_at: '2026-07-01T09:00:00+00:00',
  };
}
