import { Role } from './role.model';

export interface Administrator {
  id: number;
  email: string;
  username: string;
  phone: string;
  birth_date: string | null;
  name: string;
  is_active: 0 | 1;
  blocked: 0 | 1;
  login_attempts: number;
  last_failed_login_at: string | null;
  last_login_at: string | null;
  image_url: string | null;
  created_at: string;
  updated_at: string;
  role: Role;
  created_by?: Administrator;
  updated_by?: Administrator;
}

export type AdministratorListItem = Pick<
  Administrator,
  | 'id'
  | 'email'
  | 'username'
  | 'phone'
  | 'name'
  | 'is_active'
  | 'blocked'
  | 'image_url'
  | 'created_at'
  | 'updated_at'
  | 'role'
>;
