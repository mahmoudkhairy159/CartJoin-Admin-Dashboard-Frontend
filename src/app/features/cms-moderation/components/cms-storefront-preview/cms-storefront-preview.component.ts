import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, forkJoin } from 'rxjs';

import { AppLanguage } from '@core/i18n/i18n.service';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  CmsPreviewKind,
  CmsPreviewPayload,
  CmsStorefrontPreviewApiService,
} from '../../services/cms-storefront-preview-api.service';

type PreviewState = 'closed' | 'loading' | 'waiting' | 'ready' | 'unconfigured' | 'failed';

interface PreviewConnection {
  origin: string;
  nonce: string;
  tenantKey: string;
  src: SafeResourceUrl;
  payload: CmsPreviewPayload;
}

@Component({
  selector: 'app-cms-storefront-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionButtonComponent, TranslatePipe],
  templateUrl: './cms-storefront-preview.component.html',
  styleUrl: './cms-storefront-preview.component.scss',
})
export class CmsStorefrontPreviewComponent {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly browser = this.document.defaultView;
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('previewFrame');
  private pending?: Subscription;
  private timer: number | undefined;
  private connectedRecord?: { kind: CmsPreviewKind; id: number };

  readonly kind = input.required<CmsPreviewKind>();
  readonly recordId = input.required<number>();
  readonly state = signal<PreviewState>('closed');
  readonly locale = signal<AppLanguage>('en');
  readonly device = signal<'desktop' | 'mobile'>('desktop');
  readonly connection = signal<PreviewConnection | null>(null);
  readonly busy = computed(() => ['loading', 'waiting'].includes(this.state()));

  constructor() {
    this.browser?.addEventListener('message', this.receive);
    this.destroyRef.onDestroy(() => {
      this.browser?.removeEventListener('message', this.receive);
      this.cleanup();
    });

    effect(() => {
      const kind = this.kind();
      const id = this.recordId();
      if (
        this.connectedRecord &&
        (this.connectedRecord.kind !== kind || this.connectedRecord.id !== id)
      ) {
        this.close();
      }
    });
  }

  open(): void {
    this.locale.set(this.document.documentElement.lang === 'ar' ? 'ar' : 'en');
    this.load();
  }

  selectLanguage(locale: AppLanguage): void {
    if (this.locale() !== locale) {
      this.locale.set(locale);
      this.load();
    }
  }

  close(): void {
    this.cleanup();
    this.connectedRecord = undefined;
    this.connection.set(null);
    this.state.set('closed');
  }

  load(): void {
    this.cleanup();
    this.connection.set(null);
    this.state.set('loading');

    const browser = this.browser;
    const nonce = browser?.crypto?.randomUUID?.();
    const kind = this.kind();
    const id = this.recordId();
    const locale = this.locale();
    this.connectedRecord = { kind, id };

    if (!browser || !nonce || !Number.isSafeInteger(id) || id < 1) {
      this.state.set('failed');
      return;
    }

    const api = this.injector.get(CmsStorefrontPreviewApiService);
    this.pending = forkJoin({
      context: api.contextFor(kind, id),
      payload: api.content(kind, id, locale),
    }).subscribe({
      next: ({ context, payload }) => {
        if (!context?.preview_url) {
          this.state.set('unconfigured');
          return;
        }
        const origin = this.trustedOrigin(context.preview_url, browser.location.origin);
        if (!origin || !payload || !context.preview_tenant_key) {
          this.state.set('failed');
          return;
        }

        const url = new URL('/preview/cms-editor', origin);
        url.searchParams.set('previewOrigin', browser.location.origin);
        url.searchParams.set('previewNonce', nonce);
        url.searchParams.set('lang', locale);
        this.connection.set({
          origin,
          nonce,
          tenantKey: context.preview_tenant_key,
          src: this.sanitizer.bypassSecurityTrustResourceUrl(url.href),
          payload,
        });
        this.state.set('waiting');
        this.timer = browser.setTimeout(() => {
          this.connection.set(null);
          this.state.set('failed');
        }, 15000);
      },
      error: () => this.state.set('failed'),
    });
  }

  private readonly receive = (event: MessageEvent): void => {
    const connection = this.connection();
    const iframeWindow = this.frame()?.nativeElement.contentWindow;
    const message: unknown = event.data;
    if (
      !connection ||
      !iframeWindow ||
      event.source !== iframeWindow ||
      event.origin !== connection.origin ||
      !message ||
      typeof message !== 'object' ||
      !('nonce' in message) ||
      message.nonce !== connection.nonce ||
      !('tenantKey' in message) ||
      message.tenantKey !== connection.tenantKey ||
      !('type' in message)
    ) {
      return;
    }
    if (message.type === 'cartjoin:cms-editor:ready') {
      iframeWindow.postMessage(
        {
          type: 'cartjoin:cms-editor:update',
          nonce: connection.nonce,
          tenantKey: connection.tenantKey,
          payload: connection.payload,
        },
        connection.origin,
      );
    } else if (message.type === 'cartjoin:cms-editor:applied') {
      this.clearTimer();
      this.state.set('ready');
    }
  };

  private trustedOrigin(value: string, dashboardOrigin: string): string | null {
    try {
      const url = new URL(value);
      const local =
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        url.hostname.endsWith('.localhost');
      if (
        url.origin === dashboardOrigin ||
        url.username ||
        url.password ||
        (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
      ) {
        return null;
      }
      return url.origin;
    } catch {
      return null;
    }
  }

  private cleanup(): void {
    this.pending?.unsubscribe();
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.timer !== undefined) {
      this.browser?.clearTimeout(this.timer);
      this.timer = undefined;
    }
  }
}
