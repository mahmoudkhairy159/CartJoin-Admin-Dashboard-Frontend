import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntityReference } from '@shared/utils/entity-destinations';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterEveryRender,
  computed,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

/**
 * Tagus profile/products-customers identity composition scaled for a detail
 * hero. Chips and actions remain feature-owned projected content.
 */
@Component({
  selector: 'app-detail-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppImageComponent,
    ImagePreviewComponent,
    MatCardModule,
    MatMenuModule,
    MatButtonModule,
    EntityLinkComponent,
    TranslatePipe,
  ],
  template: `
    <mat-card
      class="app-detail-header"
      [class.tagus-card]="appearance() === 'card'"
      [class.mb-25]="appearance() === 'card'"
      [class.app-detail-header--plain]="appearance() === 'plain'"
    >
      <mat-card-content>
        <div class="app-detail-header__identity">
          <div class="app-detail-header__person">
            @if (imageUrl() || initials() || icon()) {
              <span
                class="app-detail-header__avatar"
                [class.app-detail-header__avatar--icon]="!imageUrl() && !initials() && !!icon()"
              >
                @if (visibleImageUrl(); as url) {
                  <button [appImagePreview]="url" [imagePreviewLabel]="title()">
                    <img appImage [src]="url" alt="" (appImageFailed)="failedImageUrl.set(url)" />
                  </button>
                } @else if (initials(); as fallbackInitials) {
                  <span aria-hidden="true">{{ fallbackInitials }}</span>
                } @else if (icon(); as fallbackIcon) {
                  <i [class]="fallbackIcon" aria-hidden="true"></i>
                }
              </span>
            }

            <div class="app-detail-header__headline">
              <h1
                class="fw-semibold mb-0 app-detail-header__title"
                [class.app-detail-header__title--reference]="referenceTitle()"
              >
                <ng-content select="[detailHeaderTitle]">
                  @if (titlePrefix()) {
                    <span class="app-detail-header__title-prefix">{{ titlePrefix() }} </span>
                  }
                  @if (titleReference(); as reference) {
                    <app-entity-link [type]="reference.type" [id]="reference.id" [name]="title()" />
                  } @else {
                    <bdi dir="auto">{{ title() }}</bdi>
                  }
                </ng-content>
              </h1>
              @if (subtitle(); as supportingText) {
                <p class="muted-color app-detail-header__subtitle mb-0">
                  @if (subtitleReference(); as reference) {
                    <app-entity-link [type]="reference.type" [id]="reference.id"
                      ><bdi
                        dir="auto"
                        [class.app-reference--muted]="isIdReference(supportingText)"
                        >{{ supportingText }}</bdi
                      ></app-entity-link
                    >
                  } @else {
                    <bdi dir="auto">{{ supportingText }}</bdi>
                  }
                </p>
              }
              <ng-content select="[detailHeaderSubtitle]" />
              <div class="app-detail-header__chips">
                <ng-content select="[detailHeaderChips]" />
              </div>
            </div>
          </div>

          <div class="app-detail-header__actions">
            <ng-content select="[detailHeaderActions]" />
            <div class="app-detail-header__overflow" [hidden]="!hasSecondary()">
              <button
                mat-flat-button
                class="action-button action-button--secondary app-pressable"
                type="button"
                [matMenuTriggerFor]="moreMenu"
                #moreTrigger="matMenuTrigger"
                (menuOpened)="focusMenu()"
              >
                <i class="ri-more-2-fill" aria-hidden="true"></i>
                {{ 'actions.more' | translate }}
              </button>
              <mat-menu #moreMenu="matMenu" class="detail-actions-menu" xPosition="before">
                <div
                  #menuBody
                  class="app-detail-header__overflow-body"
                  role="group"
                  tabindex="-1"
                  (keydown)="onMenuKeydown($event)"
                  (click)="closeOnAction($event)"
                >
                  <ng-content select="[detailHeaderSecondaryActions]" />
                </div>
              </mat-menu>
            </div>
          </div>
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .app-detail-header__overflow[hidden] {
      display: none;
    }

    .mat-mdc-card.app-detail-header--plain {
      margin-block-end: var(--appSpace4);
      padding-block: var(--appSpace2) var(--appSpace3);
      border: 0;
      border-radius: 0;
      background: transparent;
      box-shadow: none;
    }
    .app-detail-header--plain > .mat-mdc-card-content {
      padding: 0;
    }
    .app-detail-header--plain .app-detail-header__identity {
      align-items: flex-start;
    }
    .app-detail-header--plain .app-detail-header__title {
      font-size: clamp(var(--cj-text-2xl), 2.25vw, var(--cj-text-4xl));
      line-height: 1.3;
    }

    @media (max-width: 767px) {
      .app-detail-header--plain .app-detail-header__person {
        flex-basis: 100%;
      }
      .app-detail-header--plain .app-detail-header__actions {
        margin-inline-start: 0;
        justify-content: flex-start;
      }
    }
  `,
})
export class DetailHeaderComponent {
  private readonly menuBody = viewChild<ElementRef<HTMLElement>>('menuBody');
  private readonly moreTrigger = viewChild<MatMenuTrigger>('moreTrigger');
  readonly hasSecondary = signal(true);
  constructor() {
    afterEveryRender(() =>
      this.hasSecondary.set(!!this.menuBody()?.nativeElement.querySelector('button, a, input')),
    );
  }
  readonly title = input.required<string>();
  readonly appearance = input<'card' | 'plain'>('card');
  readonly referenceTitle = input(false);
  readonly titlePrefix = input<string | null>(null);
  readonly titleReference = input<EntityReference | null>(null);
  isIdReference(value: string): boolean {
    return /^#\d+$/.test(value.trim());
  }
  readonly subtitleReference = input<EntityReference | null>(null);
  readonly subtitle = input<string | null>(null);
  readonly imageUrl = input<string | null>(null);
  /** A broken image URL falls back to initials/icon; a new URL is retried. */
  protected readonly failedImageUrl = signal<string | null>(null);
  readonly visibleImageUrl = computed(() => {
    const url = this.imageUrl()?.trim();
    return url && url !== this.failedImageUrl() ? url : null;
  });
  readonly initials = input<string | null>(null);
  readonly icon = input<string | null>(null);

  private menuItems(): HTMLElement[] {
    return Array.from(
      this.menuBody()?.nativeElement.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a:not([aria-disabled="true"])',
      ) ?? [],
    );
  }

  focusMenu(): void {
    // Projected action components keep their permissions and handlers. Material
    // owns overlay dismissal; their native controls form the keyboard menu.
    queueMicrotask(() => {
      this.menuItems().forEach((item) => {
        if (item.getAttribute('role') === 'switch') item.setAttribute('role', 'menuitemcheckbox');
        else if (!item.hasAttribute('role')) item.setAttribute('role', 'menuitem');
      });
      this.menuItems()[0]?.focus();
    });
  }

  onMenuKeydown(event: KeyboardEvent): void {
    const items = this.menuItems();
    const index = items.indexOf(event.target as HTMLElement);
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
        next = (index + 1) % items.length;
        break;
      case 'ArrowUp':
        next = (index - 1 + items.length) % items.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = items.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    items[next]?.focus();
  }

  closeOnAction(event: MouseEvent): void {
    if ((event.target as Element).closest('button:not(:disabled), a:not([aria-disabled="true"])')) {
      this.moreTrigger()?.closeMenu();
    }
  }
}
