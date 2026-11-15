import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntityReference } from '@shared/utils/entity-destinations';
import { ChangeDetectionStrategy, Component, ElementRef, inject, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Tagus profile/products-customers identity composition scaled for a detail
 * hero. Chips and actions remain feature-owned projected content.
 */
@Component({
  selector: 'app-detail-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, EntityLinkComponent, TranslatePipe],
  host: { '(document:click)': 'closeOnOutsideClick($event)' },
  template: `
    <mat-card class="mb-25 tagus-card app-detail-header">
      <mat-card-content>
        <div class="app-detail-header__identity">
          <div class="app-detail-header__person">
            @if (imageUrl() || initials() || icon()) {
              <span
                class="app-detail-header__avatar"
                [class.app-detail-header__avatar--icon]="!imageUrl() && !initials() && !!icon()"
              >
                @if (imageUrl(); as url) {
                  <img [src]="url" alt="" />
                } @else if (initials(); as fallbackInitials) {
                  <span aria-hidden="true">{{ fallbackInitials }}</span>
                } @else if (icon(); as fallbackIcon) {
                  <i [class]="fallbackIcon" aria-hidden="true"></i>
                }
              </span>
            }

            <div class="app-detail-header__headline">
              <h1 class="fw-semibold mb-0 app-detail-header__title">
                @if (titleReference(); as reference) {
                  <app-entity-link [type]="reference.type" [id]="reference.id" [name]="title()" />
                } @else {
                  <bdi dir="auto">{{ title() }}</bdi>
                }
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
              <div class="app-detail-header__chips">
                <ng-content select="[detailHeaderChips]" />
              </div>
            </div>
          </div>

          <div class="app-detail-header__actions">
            <ng-content select="[detailHeaderActions]" />
            <details
              #overflow
              class="app-detail-header__overflow"
              tabindex="-1"
              (keydown.escape)="closeOverflow(overflow, $event)"
            >
              <summary>
                <i class="ri-more-2-fill" aria-hidden="true"></i>
                {{ 'table.columns.actions' | translate }}
              </summary>
              <div
                class="app-detail-header__overflow-body"
                role="group"
                [attr.aria-label]="'table.columns.actions' | translate"
              >
                <ng-content select="[detailHeaderSecondaryActions]" />
              </div>
            </details>
          </div>
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .app-detail-header__overflow {
      min-inline-size: 0;
      max-inline-size: 100%;
    }
    .app-detail-header__overflow:not(:has(button, a, input)) {
      display: none;
    }
    summary {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 44px;
      padding: 8px 16px;
      cursor: pointer;
      list-style: none;
      border: 1px solid var(--appControlBorderColor);
      border-radius: var(--appRadiusButton);
      color: var(--appHeadingColor);
      background: var(--appSurfaceColor);
      font-weight: 500;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    summary:focus-visible {
      outline: 2px solid var(--heraBlueColor);
      outline-offset: 2px;
    }
    summary:hover {
      background: var(--appHoverSurfaceColor);
    }
    .app-detail-header__overflow-body {
      // Reserve the expanded actions' height above the following summary.
      position: static;
      margin-block-start: 8px;
      box-sizing: border-box;
      display: grid;
      gap: 8px;
      min-inline-size: min(200px, 100%);
      max-inline-size: min(360px, 100%);
      padding: 12px;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--appRadiusCard);
      background: var(--appSurfaceColor);
      box-shadow: var(--appOverlayShadow);
    }
  `,
})
export class DetailHeaderComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly title = input.required<string>();
  readonly titleReference = input<EntityReference | null>(null);
  isIdReference(value: string): boolean {
    return /^#\d+$/.test(value.trim());
  }
  readonly subtitleReference = input<EntityReference | null>(null);
  readonly subtitle = input<string | null>(null);
  readonly imageUrl = input<string | null>(null);
  readonly initials = input<string | null>(null);
  readonly icon = input<string | null>(null);

  closeOverflow(overflow: HTMLDetailsElement, event: Event): void {
    if (!overflow.open) return;
    event.preventDefault();
    event.stopPropagation();
    overflow.open = false;
    overflow.querySelector('summary')?.focus();
  }

  closeOnOutsideClick(event: Event): void {
    const overflow = this.host.nativeElement.querySelector<HTMLDetailsElement>('details');
    if (overflow?.open && event.target instanceof Node && !overflow.contains(event.target)) {
      overflow.open = false;
    }
  }
}
