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

const NONE: TabPermission['permission'] = 'Không được phép';
const EDIT: TabPermission['permission'] = 'View + Edit';
const VALID: TabPermission['permission'][] = ['View + Edit', 'View only', 'Không được phép'];

/**
 * Quyền mặc định khi tạo tài khoản USER: chỉ Trang cá nhân ("View + Edit"), các tab khác "Không được phép".
 * Admin mở thêm tab nào thì USER mới thấy tab đó.
 */
export const DEFAULT_PERMISSIONS: TabPermission[] = Object.values(PERMISSION_TABS).map((tabName) => ({
  tabName,
  permission: tabName === PERMISSION_TABS.PERSONAL ? EDIT : NONE,
}));

/**
 * Ghép quyền đã lưu với danh sách mặc định — khớp backend (authToken.js normalizePermissions):
 * tab thiếu / giá trị lạ = "Không được phép", Trang cá nhân luôn "View + Edit".
 */
export const mergePermissions = (saved?: TabPermission[] | null): TabPermission[] =>
  DEFAULT_PERMISSIONS.map((d) => {
    if (d.tabName === PERMISSION_TABS.PERSONAL) return { ...d };
    const p = saved?.find((x) => x?.tabName === d.tabName);
    return { tabName: d.tabName, permission: p && VALID.includes(p.permission) ? p.permission : NONE };
  });

export const isAdmin = (): boolean => SessionStore.get()?.role === 'ADMIN';

/** Quyền của người đang đăng nhập với 1 tab (ADMIN luôn "View + Edit") */
export const permissionOf = (tab: PermissionTab): TabPermission['permission'] => {
  const session = SessionStore.get();
  if (!session) return NONE;
  if (session.role === 'ADMIN') return EDIT;
  return mergePermissions(session.permissions).find((p) => p.tabName === tab)?.permission ?? NONE;
};

/** Xem: tab "View only" hoặc "View + Edit". Tab "Không được phép" bị ẩn (backend cũng trả 403). */
export const canView = (tab: PermissionTab): boolean => permissionOf(tab) !== NONE;

/**
 * Sửa: CHỈ ADMIN. USER chỉ sửa Trang cá nhân của mình (trang đó không dùng canEdit);
 * ở các trang khác "View + Edit" cũng chỉ được xem.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const canEdit = (_tab: PermissionTab): boolean => isAdmin();

/** Tab ứng dụng nào được hiện trên thanh menu */
export const canOpenTab = (tab: AppTab): boolean => {
  switch (tab) {
    case 'dashboard': return canView(PERMISSION_TABS.DASHBOARD);
    case 'assets': return canView(PERMISSION_TABS.ASSETS);
    case 'department': return canView(PERMISSION_TABS.HRM) || canView(PERMISSION_TABS.CANTEEN) || canView(PERMISSION_TABS.PRODUCTION);
    case 'settings': return canView(PERMISSION_TABS.SETTINGS);
    case 'personal': return true;
    default: return false;
  }
};
