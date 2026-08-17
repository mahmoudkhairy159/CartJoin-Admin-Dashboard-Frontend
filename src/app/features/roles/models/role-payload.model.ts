export interface RoleTranslationPayload {
  name: string;
  description?: string | null;
}

export interface RolePayload {
  en: RoleTranslationPayload;
  ar: RoleTranslationPayload;
  permission_type: 'all' | 'custom';
  permissions?: string[];
}
