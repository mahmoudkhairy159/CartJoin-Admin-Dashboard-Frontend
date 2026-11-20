import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { NavigationMenuItemLinkType } from '@domain/enums/navigation-menu-item-link-type';
import { NavigationMenuItem } from '@domain/models/cms.model';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';

/** One assembled node of the menu hierarchy. */
export interface MenuItemNode {
  item: NavigationMenuItem;
  children: readonly MenuItemNode[];
}

/**
 * Assembles the flat `items[]` into a tree via `parent_id`.
 *
 * `BaseNavigationMenuResource.php:23` states the ordering contract — "Ordering
 * is guaranteed by the items() relation itself" — so this function **never
 * sorts.** It walks the array once and appends, which preserves the server's
 * order at every depth. Sorting by `sort_order` here would look harmless and
 * would silently disagree with what the storefront renders whenever two
 * siblings share a value.
 *
 * Two defensive cases, both of which surface the item rather than dropping it:
 *
 * - **Dangling `parent_id`** (a parent the response did not include) — treated
 *   as a root. A moderator must see every item that exists; hiding one because
 *   its parent is missing would hide exactly the anomaly worth looking at.
 * - **A cycle** (`a → b → a`, which the schema does not prevent) — the node
 *   whose ancestry loops back to itself is promoted to a root, so the render
 *   terminates instead of recursing forever.
 */
export function buildMenuItemTree(items: readonly NavigationMenuItem[]): readonly MenuItemNode[] {
  const nodes = new Map<number, MenuItemNode & { children: MenuItemNode[] }>();
  items.forEach((item) => nodes.set(item.id, { item, children: [] }));

  const roots: MenuItemNode[] = [];

  items.forEach((item) => {
    const node = nodes.get(item.id);
    if (!node) {
      return;
    }

    const parent =
      item.parent_id !== null && item.parent_id !== undefined
        ? nodes.get(item.parent_id)
        : undefined;

    if (!parent || parent === node || createsCycle(nodes, item)) {
      roots.push(node);
      return;
    }

    parent.children.push(node);
  });

  return roots;
}

/** Walks up `parent_id` from `item`; true when the chain returns to `item`. */
function createsCycle(nodes: ReadonlyMap<number, MenuItemNode>, item: NavigationMenuItem): boolean {
  const seen = new Set<number>([item.id]);
  let cursor = item.parent_id;

  while (cursor !== null && cursor !== undefined) {
    if (seen.has(cursor)) {
      return true;
    }
    seen.add(cursor);
    cursor = nodes.get(cursor)?.item.parent_id ?? null;
  }

  return false;
}

/**
 * A `null` `link_target` on a **detail** response for a `cms_page` or
 * `category` item means the linked entity has been deleted
 * (`NavigationMenuItemResource.php:12-17`) — the menu points at nothing. That
 * is precisely the kind of thing a moderator is looking for, so it is badged
 * rather than rendered as an empty cell.
 *
 * `EXTERNAL` items fall back to the raw `url` and `NONE` items are plain
 * labels, so neither can be "broken" in this sense.
 */
export function isBrokenMenuLink(item: NavigationMenuItem): boolean {
  return (
    item.link_target === null &&
    (item.link_type === NavigationMenuItemLinkType.CMS_PAGE ||
      item.link_type === NavigationMenuItemLinkType.CATEGORY)
  );
}

/**
 * Renders a navigation menu's items as an indented tree.
 *
 * Read-only by construction: there is no add, no edit, no delete and no
 * drag-to-reorder, because `Modules/Cms/routes/admin-api.php` exposes no
 * navigation-item route of any kind on the admin guard.
 */
@Component({
  selector: 'app-menu-item-tree',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslatePipe, StatusChipComponent],
  template: `
    @if (nodes().length === 0) {
      <p class="menu-tree__empty mb-0" data-testid="menu-tree-empty">
        {{ 'cms.menus.detail.noItems' | translate }}
      </p>
    } @else {
      <ul class="menu-tree" data-testid="menu-item-tree">
        <ng-container
          [ngTemplateOutlet]="branch"
          [ngTemplateOutletContext]="{ $implicit: nodes() }"
        />
      </ul>
    }

    <!-- One recursive template: the tree has no fixed depth. -->
    <ng-template #branch let-branchNodes>
      @for (node of branchNodes; track node.item.id) {
        <li class="menu-tree__item">
          <div class="menu-tree__row">
            <span class="menu-tree__label">
              <i class="ri-corner-down-right-line menu-tree__bullet" aria-hidden="true"></i>
              <bdi dir="auto">{{ node.item.label || ('cms.emptyValue' | translate) }}</bdi>
            </span>

            <span class="menu-tree__meta">
              <span class="menu-tree__chip">{{ linkTypeLabel(node.item) }}</span>

              @if (broken(node.item)) {
                <span class="menu-tree__broken" data-testid="menu-tree-broken">
                  <i class="ri-link-unlink-m" aria-hidden="true"></i>
                  {{ 'cms.menus.detail.brokenLink' | translate }}
                </span>
              } @else if (node.item.link_target) {
                <bdi dir="ltr" class="menu-tree__target">{{ node.item.link_target }}</bdi>
              }

              <app-status-chip [value]="node.item.is_active" [labelMap]="statusLabels()" />
            </span>
          </div>

          @if (node.children.length > 0) {
            <ul class="menu-tree__children">
              <ng-container
                [ngTemplateOutlet]="branch"
                [ngTemplateOutletContext]="{ $implicit: node.children }"
              />
            </ul>
          }
        </li>
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }

    .menu-tree,
    .menu-tree__children {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    /* Logical inline padding so the indent flips with the document direction. */
    .menu-tree__children {
      padding-inline-start: 22px;
      border-inline-start: 1px solid var(--appBorderColor);
      margin-inline-start: 8px;
    }

    .menu-tree__item + .menu-tree__item {
      margin-block-start: 6px;
    }

    .menu-tree__row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--cj-radius-sm);
      background-color: var(--appSurfaceColor);
    }

    .menu-tree__label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      font-weight: 500;
      color: var(--blackColor);
    }

    .menu-tree__bullet {
      color: var(--paragraphColor);
      font-size: var(--cj-text-md);
    }

    .menu-tree__meta {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .menu-tree__chip {
      padding: 2px 9px;
      border-radius: var(--cj-radius-sm);
      background: var(--appPrimarySoftColor);
      color: var(--heraBlueColor);
      font-size: var(--cj-text-xs);
      line-height: 1.6;
    }

    .menu-tree__target {
      max-inline-size: 260px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--cj-text-sm);
      color: var(--paragraphColor);
    }

    .menu-tree__broken {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 9px;
      border-radius: var(--cj-radius-sm);
      background: var(--appNegativeSoftColor);
      color: var(--appNegativeColor);
      font-size: var(--cj-text-xs);
      line-height: 1.6;
    }

    .menu-tree__empty {
      font-size: var(--cj-text-sm);
      color: var(--paragraphColor);
    }

    @media (max-width: 575px) {
      .menu-tree__row {
        align-items: flex-start;
        flex-direction: column;
      }

      .menu-tree__target {
        max-inline-size: none;
        white-space: normal;
        overflow-wrap: anywhere;
      }
    }
  `,
})
export class MenuItemTreeComponent {
  readonly items = input<readonly NavigationMenuItem[]>([]);
  /** Generated `NavigationMenuItemLinkType` labels, resolved by the host. */
  readonly linkTypeLabels = input<Readonly<Record<number, string>>>({});
  readonly statusLabels = input<Readonly<Record<string | number, string>>>({});
  readonly emptyValue = input<string>('—');

  readonly nodes = computed(() => buildMenuItemTree(this.items()));

  readonly broken = isBrokenMenuLink;

  /**
   * The generated label map first, `link_type_label` from the payload second.
   * The server label is localised correctly here (`NavigationMenuItemLinkType.php:29-37`
   * calls `__('cms::app…')` against real en/ar entries) but a round trip should
   * not decide how a chip reads, so it is only the fallback.
   */
  linkTypeLabel(item: NavigationMenuItem): string {
    if (item.link_type === null || item.link_type === undefined) {
      return item.link_type_label ?? this.emptyValue();
    }
    return this.linkTypeLabels()[item.link_type] ?? item.link_type_label ?? this.emptyValue();
  }
}
