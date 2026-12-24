/** Các tab chính của ứng dụng (dùng chung cho App, Header và mọi trang) */
export type AppTab = 'dashboard' | 'assets' | 'department' | 'personal' | 'settings';

export const APP_TABS: AppTab[] = ['dashboard', 'assets', 'department', 'personal', 'settings'];

export const isAppTab = (v: unknown): v is AppTab => typeof v === 'string' && (APP_TABS as string[]).includes(v);

/** Props chung của các trang có Header */
export interface PageProps {
  onLogout?: () => void;
  onTabChange?: (tab: AppTab) => void;
}
