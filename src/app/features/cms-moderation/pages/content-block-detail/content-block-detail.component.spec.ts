import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ContentBlockType } from '@domain/enums/content-block-type';
import { ContentBlock } from '@domain/models/cms.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { ContentViewerComponent } from '@shared/components/content-viewer/content-viewer.component';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ContentBlocksApiService } from '../../services/content-blocks-api.service';
import { ContentBlockDetailComponent } from './content-block-detail.component';

describe('ContentBlockDetailComponent', () => {
  let fixture: ComponentFixture<ContentBlockDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn>; moderate: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };

  async function configure(record: ContentBlock | { error: { statusCode: number } } = blockRow()) {
    api = {
      show: vi.fn(() =>
        'error' in record ? throwError(() => record.error) : of(record as ContentBlock),
      ),
      moderate: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of('Policy review') })) };

    await TestBed.configureTestingModule({
      imports: [ContentBlockDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ContentBlocksApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(emptyPage()) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '7' })),
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    }).compileComponents();

    signInWith(['content-blocks.show', 'content-blocks.moderate']);
    const created = TestBed.createComponent(ContentBlockDetailComponent);
    created.detectChanges();
    return created;
  }

  beforeEach(async () => {
    fixture = await configure();
  });

  it('renders no edit, delete, duplicate, upload or export control', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('a[href$="/edit"]')).toBeNull();
    expect(host.querySelector('form')).toBeNull();
    expect(host.querySelector('input[type="file"]')).toBeNull();

    const text = host.textContent ?? '';
    [
      'cms.blocks.actions.edit',
      'cms.blocks.actions.delete',
      'cms.blocks.actions.duplicate',
      'export.',
    ].forEach((fragment) => expect(text).not.toContain(fragment));
  });

  it('opens on Overview and adds one tab per stored locale', () => {
    expect(fixture.componentInstance.tabs().map((tab) => tab.id)).toEqual([
      'overview',
      'locale-en',
      'locale-ar',
    ]);
  });

  it('reads the non-active-locale body from the translations bundle', () => {
    expect(fixture.componentInstance.field('ar')).toBe('<p>مرحبا</p>');
    expect(fixture.componentInstance.field('en')).toBe('<script>alert(1)</script>');
  });

  it('escapes a hostile body rather than rendering it', () => {
    const host = fixture.nativeElement as HTMLElement;

    // Rendered preview is the default view. The hostile markup reaches the
    // sandboxed frame as a `srcdoc` string, so it must never materialise as a
    // live element in THIS document, in either mode.
    expect(host.querySelector('script')).toBeNull();
    expect(host.querySelector('img')).toBeNull();

    // Source mode is where the raw markup is actually shown to a moderator —
    // the one place escaping is observable as text. Assert it there rather
    // than dropping the check now that preview renders by default.
    fixture.debugElement
      .query(By.directive(ContentViewerComponent))
      .componentInstance.setMode('source');
    fixture.detectChanges();

    expect(host.querySelector('script')).toBeNull();
    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent).toContain('<script>alert(1)</script>');
  });

  it('labels the type from the generated map, not from the payload', () => {
    // `type_label` is deliberately a sentinel; the generated map must win.
    expect(fixture.componentInstance.typeLabel(blockRow())).toBe('cms.blocks.types.html');
  });

  it('moderates behind a confirm dialog and re-fetches rather than flipping is_active', async () => {
    await fixture.whenStable();
    const before = api.show.mock.calls.length;

    fixture.componentInstance.confirmModerate(blockRow());

    expect(dialog.open.mock.calls[0]![1].data.release).toBe(false);
    expect(dialog.open.mock.calls[0]![1].data.context).toBe('cms.blocks.moderate');
    expect(api.moderate).toHaveBeenCalledWith(7, 'Policy review');
    expect(api.show.mock.calls.length).toBe(before + 1);
    expect(fixture.componentInstance.record()?.is_active).toBe(1);
  });

  it('separates the working revision and published revision while inspecting configured products', async () => {
    TestBed.resetTestingModule();
    const productList = await configure({
      ...blockRow(),
      type: ContentBlockType.PRODUCT_LIST,
      revision: 3,
      published_revision: 2,
      has_unpublished_changes: true,
      product_ids: [91, 42],
      products: [{ id: 42, title: 'Linen shirt' }],
    });
    const host = productList.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="cms-working-revision"]')?.textContent).toContain(
      'cms.publication.workingRevision',
    );
    expect(host.querySelector('[data-testid="cms-published-revision"]')?.textContent).toContain(
      'cms.publication.liveRevision',
    );
    const configured = Array.from(
      host.querySelectorAll('[data-testid="cms-block-products"] li'),
      (row) => row.textContent,
    );
    expect(configured[0]).toContain('#91');
    expect(configured[0]).toContain('cms.blockSettings.unavailable');
    expect(configured[1]).toContain('Linen shirt');
  });

  it('shows CTA configuration as text without making third-party requests', async () => {
    TestBed.resetTestingModule();
    const imageCta = await configure({
      ...blockRow(),
      type: ContentBlockType.IMAGE_CTA,
      image_url: 'https://assets.example/hero.jpg',
      image_alt: 'Cedar bowl',
      cta_label: 'Shop now',
      link_url: 'https://shop.example/collection',
    });
    const host = imageCta.nativeElement as HTMLElement;
    expect(host.textContent).toContain('https://assets.example/hero.jpg');
    expect(host.textContent).toContain('Cedar bowl');
    expect(host.textContent).toContain('Shop now');
    expect(host.textContent).toContain('https://shop.example/collection');
    expect(host.querySelector('img[src="https://assets.example/hero.jpg"]')).toBeNull();
    expect(host.querySelector('a[href="https://shop.example/collection"]')).toBeNull();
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

function blockRow(): ContentBlock {
  return {
    id: 7,
    tenant_id: 3,
    key: 'homepage-hero',
    type: ContentBlockType.HTML,
    type_label: 'server-side-label',
    is_active: 1,
    content: '<script>alert(1)</script>',
    translations: {
      en: { content: '<script>alert(1)</script>' },
      ar: { content: '<p>مرحبا</p>' },
    },
    created_at: '2026-06-20T10:00:00+00:00',
    updated_at: '2026-07-01T09:00:00+00:00',
  };
}
