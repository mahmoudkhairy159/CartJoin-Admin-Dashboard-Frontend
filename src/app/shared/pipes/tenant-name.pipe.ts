import { Pipe, PipeTransform, inject } from '@angular/core';

import { TenantLookup } from '@shared/utils/tenant-lookup';

/**
 * The shared tenant name+ID projection for rows that expose only
 * `tenant_id`: the resolved tenant name, or `#<id>` until the session-wide
 * dropdown lookup resolves (and as its permanent fallback when a tenant was
 * deleted or is invisible to the current admin).
 *
 * Deliberately `pure: false`: `TenantLookup.nameFor` reads a revision signal
 * so the first call starts the shared request inside the render pass, and the
 * async bump must re-run already-rendered cells to swap `#id` for the name —
 * a pure pipe would freeze the fallback forever. The transform itself is a
 * single map read, so the per-CD cost is negligible.
 *
 * Replaces the per-component `tenantName(row)` wrapper duplicated across the
 * codebase.
 */
@Pipe({
  name: 'tenantName',
  standalone: true,
  pure: false,
})
export class TenantNamePipe implements PipeTransform {
  private readonly lookup = inject(TenantLookup);

  transform(tenantId: number | null | undefined): string {
    if (tenantId === null || tenantId === undefined) {
      return '—';
    }
    return this.lookup.nameFor(tenantId) ?? `#${tenantId}`;
  }
}
