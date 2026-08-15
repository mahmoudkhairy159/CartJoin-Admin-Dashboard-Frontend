import { PermissionKey } from '@core/authorization/permission-keys';

export interface NavItem {
  label: string;
  icon: string;
  route?: string;
  permission?: PermissionKey | readonly PermissionKey[];
  children?: readonly NavItem[];
}
