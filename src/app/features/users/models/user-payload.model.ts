/**
 * Write payloads for `POST /users` and `PUT /users/{id}`, field-for-field
 * against `StoreUserRequest` / `UpdateUserRequest`.
 *
 * - `is_active` and `blocked` are numeric `0|1` — the requests validate
 *   `integer, in:0,1`, never booleans.
 * - Sign-in identity is supplied on create. Customers set their own password
 *   after proving ownership.
 * - `email` is nullable; the backend normalizes a blank string to `null`.
 */
export interface UserCreatePayload {
  tenant_id: number;
  name: string;
  phone: string;
  is_active: 0 | 1;
  blocked: 0 | 1;
  /** Omitted (not `""`) when blank so the observer generates one server-side. */
  username?: string | null;
  /** Nullable — the backend normalizes a blank string to `null`. */
  email?: string | null;
  image?: File;
}

export type UserUpdatePayload = Pick<UserCreatePayload, 'name' | 'is_active' | 'blocked' | 'image'>;
