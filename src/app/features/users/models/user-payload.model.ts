/**
 * Write payloads for `POST /users` and `PUT /users/{id}`, field-for-field
 * against `StoreUserRequest` / `UpdateUserRequest`.
 *
 * - `is_active` and `blocked` are numeric `0|1` — the requests validate
 *   `integer, in:0,1`, never booleans.
 * - `username` is create-only: `UpdateUserRequest` has no `username` rule, so
 *   `validated()` drops it regardless of what the client sends.
 * - `password` is required on create and nullable on update; the API service
 *   omits both halves when the operator left them blank.
 * - `email` is nullable; the backend normalizes a blank string to `null`.
 */
export interface UserCreatePayload {
  tenant_id: number;
  name: string;
  phone: string;
  password: string;
  password_confirmation: string;
  is_active: 0 | 1;
  blocked: 0 | 1;
  /** Omitted (not `""`) when blank so the observer generates one server-side. */
  username?: string | null;
  /** Nullable — the backend normalizes a blank string to `null`. */
  email?: string | null;
  image?: File;
}

export type UserUpdatePayload = Omit<
  UserCreatePayload,
  'tenant_id' | 'password' | 'password_confirmation'
> & {
  tenant_id: number | null;
  password?: string;
  password_confirmation?: string;
};
