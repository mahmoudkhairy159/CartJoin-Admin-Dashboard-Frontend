import { ViewContainerRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DetailTabsComponent } from '@shared/components/detail-tabs/detail-tabs.component';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { CmsPage } from '@domain/models/cms.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { ContentViewerComponent } from '@shared/components/content-viewer/content-viewer.component';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CmsPagesApiService } from '../../services/cms-pages-api.service';
import { CmsPageDetailComponent } from './cms-page-detail.component';

describe('CmsPageDetailComponent', () => {
  let fixture: ComponentFixture<CmsPageDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn>; moderate: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };

  async function configure(
    record: CmsPage | { error: { statusCode: number } } = pageRow(),
    permissions: readonly string[] = ['cms-pages.show', 'cms-pages.moderate'],
  ) {
    api = {
      show: vi.fn(() =>
        'error' in record ? throwError(() => record.error) : of(record as CmsPage),
      ),
      moderate: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of('Policy review') })) };

    await TestBed.configureTestingModule({
      imports: [CmsPageDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CmsPagesApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(emptyPage()) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '12' })),
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    }).compileComponents();

    signInWith(permissions as never);
    const created = TestBed.createComponent(CmsPageDetailComponent);
    created.detectChanges();
    return created;
  }

  beforeEach(async () => {
    fixture = await configure();
  });

  it('renders no edit, delete, publish, restore or upload control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href$="/edit"]')).toBeNull();
    expect(host.querySelector('input[type="file"]')).toBeNull();
    expect(host.querySelector('form')).toBeNull();

    const text = host.textContent ?? '';
    [
      'cms.pages.actions.edit',
      'cms.pages.actions.delete',
      'cms.pages.actions.publish',
      'cms.pages.actions.restore',
    ].forEach((fragment) => expect(text).not.toContain(fragment));
  });

  it('opens on Overview and adds one tab per stored locale', () => {
    const ids = fixture.componentInstance.tabs().map((tab) => tab.id);
    expect(ids).toEqual(['overview', 'locale-en', 'locale-ar']);
  });

  /**
   * The locale panels are declared statically precisely so `app-detail-tabs`'s
   * content query can find them; a template hidden inside a control-flow block
   * would leave the tab rendering an empty panel. This asserts the wiring
   * rather than the copy.
   */
  it('supplies a panel template for every locale tab it declares', async () => {
    await fixture.whenStable();
    const tabs = fixture.debugElement.query(
      (node) => node.componentInstance instanceof DetailTabsComponent,
    ).componentInstance as DetailTabsComponent;

    fixture.componentInstance.tabs().forEach((tab) => {
      expect(tabs.templateFor(tab.id)).not.toBeNull();
    });
  });

  it('renders the Arabic panel with the content locale direction when it is selected', async () => {
    await fixture.whenStable();
    const panel = TestBed.createComponent(CmsPageDetailComponent);
    panel.detectChanges();

    // Render the projected Arabic panel directly: mat-tab bodies are lazy, and
    // driving the tab group needs router query params the stub does not carry.
    const tabs = panel.debugElement.query(
      (node) => node.componentInstance instanceof DetailTabsComponent,
    ).componentInstance as DetailTabsComponent;
    const template = tabs.templateFor('locale-ar');
    const view = panel.componentRef.injector.get(ViewContainerRef).createEmbeddedView(template!);
    view.detectChanges();

    const arabic = (view.rootNodes as HTMLElement[]).find(
      (node) => node.querySelector?.('bdi[dir="rtl"]') ?? null,
    );
    expect(arabic?.querySelector('bdi[dir="rtl"]')?.textContent?.trim()).toBe('سياسة الإرجاع');
    expect(arabic?.querySelector('bdi[lang="ar"]')).not.toBeNull();
  });

  it('renders the non-active-locale translation with the content locale direction', () => {
    // The record's ambient values are English; the Arabic row must still be
    // readable, and readable *as Arabic*.
    expect(fixture.componentInstance.field('ar', 'title')).toBe('سياسة الإرجاع');
    expect(fixture.componentInstance.direction('ar')).toBe('rtl');
    expect(fixture.componentInstance.direction('en')).toBe('ltr');
  });

  it('drops a locale tab the payload does not carry', async () => {
    TestBed.resetTestingModule();
    const arabicOnly = await configure({
      ...pageRow(),
      translations: {
        ar: { title: 'سياسة', content: null, meta_title: null, meta_description: null },
      },
    });
    expect(arabicOnly.componentInstance.tabs().map((tab) => tab.id)).toEqual([
      'overview',
      'locale-ar',
    ]);
  });

  it('escapes hostile page content instead of rendering it', () => {
    const host = fixture.nativeElement as HTMLElement;

    // Rendered preview is the default view. Hostile markup reaches the
    // sandboxed frame as a `srcdoc` string, so it must never become a live
    // element in THIS document, in either mode.
    expect(host.querySelector('script')).toBeNull();

    // Source mode is the one place the raw markup is shown to a moderator,
    // so that is where escaping is observable as text.
    fixture.debugElement
      .query(By.directive(ContentViewerComponent))
      .componentInstance.setMode('source');
    fixture.detectChanges();

    expect(host.querySelector('script')).toBeNull();
    expect(host.textContent).toContain('<script>alert(1)</script>');
  });

  describe('moderate', () => {
    it('confirms, calls the endpoint once, then re-fetches instead of flipping state', async () => {
      await fixture.whenStable();
      const before = api.show.mock.calls.length;

      fixture.componentInstance.confirmModerate(pageRow());

      const data = dialog.open.mock.calls[0]![1].data;
      expect(data.release).toBe(false);
      expect(data.context).toBe('cms.pages.moderate');
      expect(api.moderate).toHaveBeenCalledWith(12, 'Policy review');
      // The response is message-only; the new status can only come from a read.
      expect(api.show.mock.calls.length).toBe(before + 1);
      // And nothing was written locally in the meantime.
      expect(fixture.componentInstance.record()?.status).toBe(CmsPageStatus.PUBLISHED);
    });

    it('is hidden once the page is archived', () => {
      expect(
        fixture.componentInstance.canModerate({ ...pageRow(), status: CmsPageStatus.ARCHIVED }),
      ).toBe(false);
    });
  });

  it('renders a not-found state for a 404 without signing the operator out', async () => {
    TestBed.resetTestingModule();
    const missing = await configure({ error: { statusCode: 404 } });
    expect(missing.componentInstance.status()).toBe('not-found');
    expect(missing.componentInstance.record()).toBeNull();
  });
});

function emptyPage() {
  return {
    items: [],
    pagination: { total: 0, per_page: 10, current_page: 1, last_page: 1, from: null, to: null },
  };
}

function pageRow(): CmsPage {
  return {
    id: 12,
    tenant_id: 3,
    slug: 'returns-policy',
    status: CmsPageStatus.PUBLISHED,
    status_label: 'Published',
    published_at: '2026-07-01T09:00:00+00:00',
    sort_order: 1,
    title: 'Returns Policy',
    content: '<script>alert(1)</script>',
    meta_title: 'Returns',
    meta_description: null,
    media: [],
    translations: {
      en: {
        title: 'Returns Policy',
        content: '<script>alert(1)</script>',
        meta_title: 'Returns',
        meta_description: null,
      },
      ar: {
        title: 'سياسة الإرجاع',
        content: '<p>نص</p>',
        meta_title: null,
        meta_description: null,
      },
    },
    created_at: '2026-06-20T10:00:00+00:00',
    updated_at: '2026-07-01T09:00:00+00:00',
  };
}
