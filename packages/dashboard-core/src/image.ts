import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnChanges,
  Renderer2,
  SimpleChanges,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

export interface ImageSource {
  url: string;
  width?: number;
  height?: number;
}

/** Native width descriptors for same-origin and HTTP(S) image candidates. */
export function imageSrcset(sources: readonly ImageSource[] | null | undefined): string | null {
  const urlsByWidth = new Map<number, string>();
  for (const { width, url } of sources ?? []) {
    if (typeof width !== 'number' || !Number.isSafeInteger(width) || width <= 0) continue;
    if (!url || /[\s,]/.test(url)) continue;
    if (/^[a-z][a-z\d+.-]*:/i.test(url) && !/^https?:\/\//i.test(url)) continue;
    if (!urlsByWidth.has(width)) urlsByWidth.set(width, url);
  }
  return (
    [...urlsByWidth]
      .sort(([left], [right]) => left - right)
      .map(([width, url]) => `${url} ${width}w`)
      .join(', ') || null
  );
}

const TRANSPARENT_PLACEHOLDER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * Native img host so picture sources, alt text, dimensions, and existing image
 * events keep their browser behavior. Opt out of loading attributes if a
 * co-located NgOptimizedImage owns them.
 */
@Component({
  selector: 'img[appImage]',
  standalone: true,
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    loading: 'lazy',
    decoding: 'async',
    '[class.app-image-placeholder]': 'showPlaceholder()',
    '(error)': 'onError($event)',
    '(load)': 'onLoad()',
  },
  styles: [
    ':host(.app-image-placeholder) { background-color: var(--app-image-placeholder, var(--mat-sys-surface-container, #f3f4f6)); }',
  ],
})
export class AppImageComponent implements OnChanges {
  readonly appImagePriority = input(false, { transform: booleanAttribute });
  readonly appImageManageLoading = input(true, { transform: booleanAttribute });
  readonly appImagePlaceholder = input(false, { transform: booleanAttribute });
  readonly appImageFallback = input<string | null>();
  readonly appImageSources = input<readonly ImageSource[] | null>();
  readonly appImageSizes = input<string>();
  readonly appImageFailed = output<Event>();

  private readonly image = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);
  private readonly loaded = signal(false);
  private ownsSourceSet = false;
  protected readonly showPlaceholder = computed(() => this.appImagePlaceholder() && !this.loaded());

  ngOnChanges(changes: SimpleChanges<AppImageComponent>): void {
    if (!this.appImageManageLoading()) return;

    const priority = this.appImagePriority();
    this.renderer.setAttribute(this.image, 'loading', priority ? 'eager' : 'lazy');
    if (priority) this.renderer.setAttribute(this.image, 'fetchpriority', 'high');
    else this.renderer.removeAttribute(this.image, 'fetchpriority');

    if (changes.appImageSources || changes.appImageSizes) {
      const sourceSet = imageSrcset(this.appImageSources());
      if (sourceSet) {
        this.renderer.setAttribute(this.image, 'sizes', this.appImageSizes() ?? '100vw');
        this.renderer.setAttribute(this.image, 'srcset', sourceSet);
        this.ownsSourceSet = true;
      } else if (this.ownsSourceSet) {
        this.removeSourceSet();
      }
    }
  }

  protected onLoad(): void {
    this.loaded.set(this.image.getAttribute('src') !== TRANSPARENT_PLACEHOLDER);
  }

  protected onError(event: Event): void {
    this.loaded.set(false);
    const picture = this.image.parentElement?.tagName === 'PICTURE';
    if (this.ownsSourceSet && !picture) {
      // Without width candidates the browser tries the unchanged original src.
      this.removeSourceSet();
      return;
    }

    const fallback =
      this.appImageFallback() ?? (this.appImagePlaceholder() ? TRANSPARENT_PLACEHOLDER : undefined);
    if (this.image.getAttribute('src') === TRANSPARENT_PLACEHOLDER) return;
    if (
      fallback &&
      !this.image.getAttribute('srcset') &&
      !picture &&
      this.image.getAttribute('src') !== fallback
    ) {
      this.renderer.setAttribute(this.image, 'src', fallback);
      if (fallback !== TRANSPARENT_PLACEHOLDER) return;
    }
    this.appImageFailed.emit(event);
  }

  private removeSourceSet(): void {
    this.renderer.removeAttribute(this.image, 'srcset');
    this.renderer.removeAttribute(this.image, 'sizes');
    this.ownsSourceSet = false;
  }
}
