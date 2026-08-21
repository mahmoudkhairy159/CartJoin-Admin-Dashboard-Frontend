/**
 * Minimal, read-only tenant-administrator shape.
 *
 * This exists only to populate the tenant **owners** picker (R-103): the owners
 * editor needs the administrators belonging to a tenant, and that data lives in
 * a different backend module — the subject of feature 005.
 *
 * ⚠️ Feature 005 **extends** this model and its service rather than replacing
 * them (OPEN-13). Adding a second `TenantAdmin` model or a second
 * `TenantAdminsApiService` would leave the application with two of each for one
 * resource. Keep this export when the full model lands.
 */
export interface TenantAdminOption {
  id: number;
  name: string;
  email: string;
  image_url: string | null;
}

/**
 * Write-only owners payload. The platform never returns the current owner set
 * (D-003), so there is no read model — every visit starts with an empty
 * selection (FR-042).
 *
 * `owner_ids` must be non-empty (B-003). The service rejects an empty array
 * before any request leaves the client.
 */
export interface TenantOwnersPayload {
  owner_ids: number[];
}
