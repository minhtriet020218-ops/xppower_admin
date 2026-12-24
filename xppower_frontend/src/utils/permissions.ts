import { SessionStore } from '../services/SessionStore';
import type { TabPermission } from '../services/UserService';
import type { AppTab } from '../types/navigation';

/** Tên tab trong ma trận phân quyền — khớp backend (authToken.js TABS) */
export const PERMISSION_TABS = {
  DASHBOARD: 'Trang chủ',
  ASSETS: 'Quản lý tài sản',
  PERSONAL: 'Trang cá nhân',
  SETTINGS: 'Cài đặt',
  HRM: 'HRM',
  PRODUCTION: 'Production',
  CANTEEN: 'Canteen',
} as const;

export type PermissionTab = (typeof PERMISSION_TABS)[keyof typeof PERMISSION_TABS];

export const DEFAULT_PERMISSIONS: TabPermission[] = [
  { tabName: 'Trang chủ', permission: 'View + Edit' },
  { tabName: 'Quản lý tài sản', permission: 'View + Edit' },
  { tabName: 'Trang cá nhân', permission: 'View + Edit' },
  { tabName: 'Cài đặt', permission: 'View only' },
  { tabName: 'HRM', permission: 'View + Edit' },
  { tabName: 'Production', permission: 'View + Edit' },
  { tabName: 'Canteen', permission: 'Không được phép' },
];

/** Ghép quyền đã lưu với danh sách mặc định (user cũ có permissions = [] vẫn hiện đủ các dòng) */
export const mergePermissions = (saved?: TabPermission[] | null): TabPermission[] =>
  DEFAULT_PERMISSIONS.map((d) => ({ ...d, ...(saved?.find((p) => p.tabName === d.tabName) ?? {}) }));

export const isAdmin = (): boolean => SessionStore.get()?.role === 'ADMIN';

/**
 * Xem: như bản gốc, MỌI tài khoản đều xem được mọi tab (kể cả tab đặt "Không được phép").
 * Quyền sửa: xem canEdit.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const canView = (_tab: PermissionTab): boolean => true;

/**
 * Sửa: CHỈ ADMIN. USER chỉ xem các trang; riêng Trang cá nhân luôn sửa được dữ liệu của chính mình
 * (trang đó không dùng canEdit). Ma trận quyền trong Cài đặt được lưu nhưng không cấp quyền sửa.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const canEdit = (_tab: PermissionTab): boolean => isAdmin();

/** Tab ứng dụng nào người dùng được mở — như bản gốc: hiện đủ 5 tab cho mọi tài khoản */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const canOpenTab = (_tab: AppTab): boolean => true;
