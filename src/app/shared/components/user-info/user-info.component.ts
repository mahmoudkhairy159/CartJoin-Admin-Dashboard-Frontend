import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

import { personInitials } from '@shared/utils/person-initials';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntityReference } from '@shared/utils/entity-destinations';

/** Media slot outline: circles for people/organisations, rounded squares for catalog media. */
export type MediaCellShape = 'circle' | 'rounded';
/** `md` is the Tagus products-customers identity cell; `sm` fits dense catalog rows. */
export type MediaCellSize = 'md' | 'sm';
type MediaCellLayout = 'identity' | 'thumbnail' | 'label';

/**
 * Tagus products-customers `.user-info` cell, shared as the app's one
 * media + text cell (`app-media-cell` is the same component for catalog rows).
 *
 * The media slot is always rendered first in the DOM, so it sits at the
 * inline-start edge in both LTR and RTL and every row's text starts at the
 * same offset. A missing or broken image falls back to initials (people) or
 * `fallbackIcon` (products, brands, categories, banners…). The row follows
 * the dashboard direction while the name and subtitle are bidi-isolated.
 * Project extra chips into the title row.
 */
@Component({
  imports: [
    AppImageComponent,
    EntityLinkComponent,
    ImagePreviewComponent,
    NgTemplateOutlet,
    TranslatePipe,
  ],
  selector: 'app-user-info, app-media-cell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
  `,
  template: `
    <div
      class="user-info app-media-cell"
      [class.app-media-cell--rounded]="layout() === 'thumbnail' || shape() === 'rounded'"
      [class.app-media-cell--sm]="size() === 'sm'"
      [class.app-media-cell--thumbnail]="layout() === 'thumbnail'"
      [class.app-media-cell--label]="layout() === 'label'"
    >
      @if (layout() !== 'label') {
        <span class="app-media-cell__media">
          @if (visibleImageUrl(); as url) {
            <ng-template #thumbnail>
              <img
                appImage
                class="app-media-cell__image"
                [src]="url"
                [appImageSources]="imageSources()"
                [appImageSizes]="imageSizes()"
                alt=""
                (appImageFailed)="markFailed(url)"
              />
            </ng-template>
            @if (previewEnabled()) {
              <button
                [appImagePreview]="url"
                [imagePreviewLabel]="name()"
                [imagePreviewHover]="true"
                [imagePreviewSources]="imageSources()"
              >
                <ng-container [ngTemplateOutlet]="thumbnail" />
              </button>
            } @else {
              <ng-container [ngTemplateOutlet]="thumbnail" />
            }
          } @else if (layout() === 'thumbnail') {
            <span role="img" [aria-label]="'detailPresentation.noImage' | translate">
              <i
                class="app-media-cell__icon"
                [class]="fallbackIcon() || 'ri-image-line'"
                aria-hidden="true"
              ></i>
            </span>
          } @else if (fallbackIcon(); as icon) {
            <i class="app-media-cell__icon" [class]="icon" aria-hidden="true"></i>
          } @else {
            <span class="user-info__initials" aria-hidden="true">{{ initials() }}</span>
          }
        </span>
      }
      @if (layout() !== 'thumbnail') {
        <div class="title app-media-cell__text">
          <span class="app-media-cell__title fw-semibold">
            @if (nameReference(); as reference) {
              <app-entity-link [type]="reference.type" [id]="reference.id">
                <bdi class="app-media-cell__name" dir="auto">{{ name() }}</bdi>
              </app-entity-link>
            } @else {
              <bdi class="app-media-cell__name" dir="auto">{{ name() }}</bdi>
            }
            <ng-content />
          </span>
          @if (subtitle()) {
            <span class="app-media-cell__subtitle muted-color" [attr.title]="subtitle()"
              ><bdi dir="auto">{{ subtitle() }}</bdi></span
            >
          }
        </div>
      }
    </div>
  `,
})
export class UserInfoComponent {
  readonly name = input.required<string | null | undefined>();
  readonly nameReference = input<EntityReference | null>();
  readonly subtitle = input<string | null | undefined>('');
  readonly imageSources = input<readonly ImageSource[]>();
  readonly imageUrl = input<string | null | undefined>(null);
  readonly previewEnabled = input(false);
  readonly layout = input<MediaCellLayout>('identity');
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
  protected readonly imageSizes = computed(() => {
    if (this.layout() === 'thumbnail') return '44px';
    return this.size() === 'sm' ? '36px' : '40px';
  });

  markFailed(url: string): void {
    this.failedImageUrl.set(url);
  }
}
