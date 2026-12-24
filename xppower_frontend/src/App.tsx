import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { LoginPage } from './pages/LoginPage';
import { AuthService } from './services/AuthService';
import { SessionStore } from './services/SessionStore';
import { SESSION_EXPIRED_EVENT } from './services/api/AxiosClient';
import { ToastHost } from './components/common/ToastHost';
import { APP_CONFIG } from './config';
import { APP_TABS, isAppTab, type AppTab } from './types/navigation';
import { canOpenTab } from './utils/permissions';
import { toast } from './utils/toast';

// Mỗi trang tách thành 1 file JS riêng: lần đầu chỉ tải trang đang mở (trước đây 1 file > 500KB)
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const AssetManagementPage = lazy(() => import('./pages/AssetManagementPage').then((m) => ({ default: m.AssetManagementPage })));
const DepartmentPage = lazy(() => import('./pages/DepartmentPage').then((m) => ({ default: m.DepartmentPage })));
const PersonalPage = lazy(() => import('./pages/PersonalPage').then((m) => ({ default: m.PersonalPage })));
const UserManagementSettingPage = lazy(() => import('./pages/UserManagementSettingPage').then((m) => ({ default: m.UserManagementSettingPage })));

const firstAllowedTab = (): AppTab => APP_TABS.find(canOpenTab) ?? 'personal';

/** Tab trên URL (#assets) > tab đã lưu > tab đầu tiên được phép */
const initialTab = (): AppTab => {
  const fromHash = window.location.hash.replace('#', '');
  const saved = isAppTab(fromHash) ? fromHash : sessionStorage.getItem('currentTab');
  return isAppTab(saved) && canOpenTab(saved) ? saved : firstAllowedTab();
};

const PageLoading = () => (
  <div className="d-flex justify-content-center align-items-center min-vh-100 bg-light">
    <div className="spinner-border text-success" role="status"><span className="visually-hidden">Đang tải...</span></div>
  </div>
);

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => AuthService.isAuthenticated());
  const [logoutMessage, setLogoutMessage] = useState('');
  const [currentTab, setCurrentTab] = useState<AppTab>(() => (AuthService.isAuthenticated() ? initialTab() : 'dashboard'));
  const [, setSessionVersion] = useState(0); // render lại khi quyền thay đổi
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTabChange = useCallback((tab: AppTab) => {
    const next = canOpenTab(tab) ? tab : firstAllowedTab();
    setCurrentTab(next);
    sessionStorage.setItem('currentTab', next);
    if (window.location.hash !== `#${next}`) window.history.pushState(null, '', `#${next}`);
  }, []);

  const handleLoginSuccess = () => {
    setIsLoggedIn(true);
    setLogoutMessage('');
    handleTabChange(initialTab());
  };

  const handleLogout = useCallback((message = 'Đã đăng xuất thành công!') => {
    AuthService.logout();
    sessionStorage.removeItem('currentTab');
    setCurrentTab('dashboard');
    setIsLoggedIn(false);
    setLogoutMessage(message);
  }, []);

  // Nút Back/Forward của trình duyệt chuyển tab
  useEffect(() => {
    const onPop = () => {
      const tab = window.location.hash.replace('#', '');
      if (isAppTab(tab) && canOpenTab(tab)) setCurrentTab(tab);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Server báo 401 (hết hạn, bị khoá, đổi mật khẩu ở nơi khác) -> về trang đăng nhập
  useEffect(() => {
    const onExpired = (e: Event) => {
      if (!SessionStore.get()) return;
      const detail = (e as CustomEvent<string>).detail;
      handleLogout(detail || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [handleLogout]);

  // Đọc lại quyền từ server khi mở app (admin vừa đổi quyền thì có hiệu lực ngay)
  useEffect(() => {
    if (!isLoggedIn) return;
    AuthService.refreshSession()
      .then(() => {
        setSessionVersion((v) => v + 1);
        setCurrentTab((tab) => (canOpenTab(tab) ? tab : firstAllowedTab()));
      })
      .catch(() => { /* 401 đã được xử lý ở trên; lỗi mạng thì giữ phiên cũ */ });
  }, [isLoggedIn]);

  // Tự đăng xuất khi không thao tác (VITE_IDLE_TIMEOUT_MINUTES). Bỏ qua nếu chọn "Ghi nhớ đăng nhập".
  useEffect(() => {
    if (!isLoggedIn || !APP_CONFIG.idleTimeoutMs || SessionStore.get()?.remember) return;

    const resetTimer = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        const minutes = Math.round(APP_CONFIG.idleTimeoutMs / 60000);
        toast.warning(`Phiên làm việc đã hết hạn do bạn không hoạt động trong ${minutes} phút!`);
        handleLogout(`Đã tự đăng xuất sau ${minutes} phút không hoạt động.`);
      }, APP_CONFIG.idleTimeoutMs);
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'] as const;
    events.forEach((event) => window.addEventListener(event, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      events.forEach((event) => window.removeEventListener(event, resetTimer));
    };
  }, [isLoggedIn, handleLogout]);

  if (!isLoggedIn) {
    return (
      <>
        <LoginPage onLoginSuccess={handleLoginSuccess} logoutMessage={logoutMessage} />
        <ToastHost />
      </>
    );
  }

  const pageProps = { onLogout: () => handleLogout(), onTabChange: handleTabChange };

  return (
    <div className="app-container">
      <Suspense fallback={<PageLoading />}>
        {currentTab === 'dashboard' && <DashboardPage {...pageProps} />}
        {currentTab === 'assets' && <AssetManagementPage {...pageProps} />}
        {currentTab === 'department' && <DepartmentPage {...pageProps} />}
        {currentTab === 'personal' && <PersonalPage {...pageProps} />}
        {currentTab === 'settings' && <UserManagementSettingPage {...pageProps} />}
      </Suspense>
      <ToastHost />
    </div>
  );
}

export default App;
