/**
 * Depth of the deepest node in a tree — the tree includes inactive categories
 * at every level (`activeOnly: false` on the admin surface), so the count is
 * complete. Used for the client-side 5-level nesting pre-check: the backend
 * enforces the cap in the service and surfaces a violation as a **500** with a
 * flat `errors[]` array, not a mappable 422.
 */
export const CATEGORY_MAX_DEPTH = 5;

export function categoryTreeDepth(nodes: readonly TreeNodeLike[]): number {
  let max = 0;
  for (const node of nodes) {
    max = Math.max(max, 1 + categoryTreeDepth(node.children ?? []));
  }
  return max;
}

/** Ids of `id` plus its whole descendant subtree. */
export function categorySubtreeIds(nodes: readonly TreeNodeLike[], id: number): Set<number> {
  const ids = new Set<number>();
  collectSubtree(nodes, id, ids, false);
  return ids;
}

/**
 * Depth a category would sit at if parented under `parentId` — 1 for a root.
 * Returns `null` when the parent is not in the tree (e.g. another tenant's).
 */
export function categoryDepthUnderParent(
  nodes: readonly TreeNodeLike[],
  parentId: number,
): number | null {
  const parentDepth = findDepth(nodes, parentId, 1);
  return parentDepth === null ? null : parentDepth + 1;
}

export interface TreeNodeLike {
  id: number;
  children?: readonly TreeNodeLike[];
}

function collectSubtree(
  nodes: readonly TreeNodeLike[],
  id: number,
  ids: Set<number>,
  inside: boolean,
): void {
  for (const node of nodes) {
    const isTarget = node.id === id;
    if (isTarget || inside) {
      ids.add(node.id);
    }
    collectSubtree(node.children ?? [], id, ids, isTarget || inside);
  }
}

function findDepth(nodes: readonly TreeNodeLike[], id: number, depth: number): number | null {
  for (const node of nodes) {
    if (node.id === id) {
      return depth;
    }
    const child = findDepth(node.children ?? [], id, depth + 1);
    if (child !== null) {
      return child;
    }
  }
  return null;
}
