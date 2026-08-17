export interface AdminCreatePayload {
  name: string;
  username?: string;
  email: string;
  phone: string;
  birth_date?: string | null;
  is_active: 0 | 1;
  blocked: 0 | 1;
  role_id: number;
  password: string;
  password_confirmation: string;
  image?: File;
}

export type AdminUpdatePayload = Omit<
  AdminCreatePayload,
  'username' | 'password' | 'password_confirmation'
> & {
  password?: string;
  password_confirmation?: string;
};

export interface ImportAdminsPayload {
  file: File;
  chunk_size?: number;
  override?: 0 | 1;
}
