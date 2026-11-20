import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CmsStorefrontPreviewApiService } from '../../services/cms-storefront-preview-api.service';
import { CmsStorefrontPreviewComponent } from './cms-storefront-preview.component';

describe('CmsStorefrontPreviewComponent', () => {
  const nonce = '01234567-89ab-4def-8abc-0123456789ab';
  const origin = 'https://store.example.test';
  const tenantKey = 'preview-tenant-key';

  const contextFor = vi.fn();
  const content = vi.fn();

  async function create(previewUrl: string | null = origin) {
    vi.spyOn(window.crypto, 'randomUUID').mockReturnValue(nonce);
    contextFor.mockReturnValue(of({ preview_url: previewUrl, preview_tenant_key: tenantKey }));
    content.mockReturnValue(of({ kind: 'pages', locale: 'en', title: 'Previewable' }));
    await TestBed.configureTestingModule({
      imports: [CmsStorefrontPreviewComponent],
      providers: [
        provideTranslateService(),
        { provide: CmsStorefrontPreviewApiService, useValue: { contextFor, content } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(CmsStorefrontPreviewComponent);
    fixture.componentRef.setInput('kind', 'pages');
    fixture.componentRef.setInput('recordId', 12);
    fixture.detectChanges();
    fixture.componentInstance.open();
    fixture.detectChanges();

    return fixture;
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shares the preview only with the bound storefront frame and its ready message', async () => {
    const fixture = await create();
    const iframe = (fixture.nativeElement as HTMLElement).querySelector('iframe');
    const frameWindow = iframe?.contentWindow;
    expect(frameWindow).toBeTruthy();
    expect(iframe?.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin');
    const src = new URL(iframe?.src ?? '');
    expect(src.origin).toBe(origin);
    expect(src.pathname).toBe('/preview/cms-editor');
    expect(src.searchParams.get('previewNonce')).toBe(nonce);
    expect(src.searchParams.get('previewOrigin')).toBe(window.location.origin);

    const post = vi.spyOn(frameWindow!, 'postMessage').mockImplementation(() => undefined);
    const ready = { type: 'cartjoin:cms-editor:ready', nonce, tenantKey };
    window.dispatchEvent(new MessageEvent('message', { data: ready, origin, source: window }));
    window.dispatchEvent(
      new MessageEvent('message', {
        data: ready,
        origin: 'https://wrong.example.test',
        source: frameWindow,
      }),
    );
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { ...ready, tenantKey: 'another-tenant' },
        origin,
        source: frameWindow,
      }),
    );
    expect(post).not.toHaveBeenCalled();

    window.dispatchEvent(new MessageEvent('message', { data: ready, origin, source: frameWindow }));
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'cartjoin:cms-editor:update', nonce, tenantKey }),
      origin,
    );
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { ...ready, type: 'cartjoin:cms-editor:applied' },
        origin,
        source: frameWindow,
      }),
    );
    expect(fixture.componentInstance.state()).toBe('ready');
  });

  it('blocks the dashboard origin and shows a missing origin without opening an iframe', async () => {
    const fixture = await create(window.location.origin);
    expect(fixture.componentInstance.state()).toBe('failed');
    expect((fixture.nativeElement as HTMLElement).querySelector('iframe')).toBeNull();
    contextFor.mockReturnValue(of({ preview_url: null, preview_tenant_key: tenantKey }));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.componentInstance.state()).toBe('unconfigured');
  });
});
