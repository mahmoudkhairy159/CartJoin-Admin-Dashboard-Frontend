import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { personInitials } from '@shared/utils/person-initials';

/** Media slot outline: circles for people/organisations, rounded squares for catalog media. */
export type MediaCellShape = 'circle' | 'rounded';
/** `md` is the Tagus products-customers identity cell; `sm` fits dense catalog rows. */
export type MediaCellSize = 'md' | 'sm';

/**
 * Tagus products-customers `.user-info` cell, shared as the app's one
 * media + text cell (`app-media-cell` is the same component for catalog rows).
 *
 * The media slot is always rendered first in the DOM, so it sits at the
 * inline-start edge in both LTR and RTL and every row's text starts at the
 * same offset. A missing or broken image falls back to initials (people) or
 * `fallbackIcon` (products, brands, categories, banners…). Direction is never
 * set here: the row inherits the document direction and only the name and
 * subtitle text are bidi-isolated. Project extra chips into the title row.
 */
@Component({
  imports: [AppImageComponent],
  selector: 'app-user-info, app-media-cell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="user-info app-media-cell"
      [class.app-media-cell--rounded]="shape() === 'rounded'"
      [class.app-media-cell--sm]="size() === 'sm'"
    >
      <span class="app-media-cell__media" aria-hidden="true">
        @if (visibleImageUrl(); as url) {
          <img
            appImage
            class="app-media-cell__image"
            [src]="url"
            [appImageSources]="imageSources()"
            [appImageSizes]="size() === 'sm' ? '36px' : '42px'"
            alt=""
            (appImageFailed)="markFailed(url)"
          />
        } @else if (fallbackIcon(); as icon) {
          <i class="app-media-cell__icon" [class]="icon"></i>
        } @else {
          <span class="user-info__initials">{{ initials() }}</span>
        }
      </span>
      <div class="title app-media-cell__text">
        <span class="app-media-cell__title fw-semibold">
          <bdi class="app-media-cell__name" dir="auto">{{ name() }}</bdi>
          <ng-content />
        </span>
        @if (subtitle()) {
          <span class="app-media-cell__subtitle muted-color" [attr.title]="subtitle()"
            ><bdi dir="auto">{{ subtitle() }}</bdi></span
          >
        }
      </div>
    </div>
  `,
})
export class UserInfoComponent {
  readonly name = input.required<string | null | undefined>();
  readonly subtitle = input<string | null | undefined>('');
  readonly imageSources = input<readonly ImageSource[]>();
  readonly imageUrl = input<string | null | undefined>(null);
  readonly shape = input<MediaCellShape>('circle');
  readonly size = input<MediaCellSize>('md');
  /** Remix icon class for the no-image fallback; `null` renders initials. */
  readonly fallbackIcon = input<string | null>(null);

  /** The last URL that failed to load; a new URL is tried again. */
  protected readonly failedImageUrl = signal<string | null>(null);

  readonly visibleImageUrl = computed(() => {
    const url = this.imageUrl()?.trim();
    return url && url !== this.failedImageUrl() ? url : null;
  });

  readonly initials = computed(() => personInitials(this.name() ?? ''));

  markFailed(url: string): void {
    this.failedImageUrl.set(url);
  }
}
