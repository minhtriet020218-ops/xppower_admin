import React, { useState, useEffect, useRef } from 'react';
import type { AppTab } from '../../types/navigation';
import { SessionStore } from '../../services/SessionStore';
import { AxiosClient } from '../../services/api/AxiosClient';
import { API_ENDPOINTS } from '../../services/api/Endpoints';
import { canEdit, canOpenTab, PERMISSION_TABS } from '../../utils/permissions';
import { ChangePasswordModal } from '../common/ChangePasswordModal';

interface HeaderProps {
  username?: string;
  onLogout?: () => void;
  activeTab?: AppTab;
  onTabChange?: (tab: AppTab) => void;
}

const NAV: { tab: AppTab; label: string }[] = [
  { tab: 'dashboard', label: 'Trang chủ' },
  { tab: 'assets', label: 'Quản Lý Tài sản' },
  { tab: 'department', label: '🏛 Bộ phận' },
  { tab: 'personal', label: 'Trang cá nhân' },
  { tab: 'settings', label: '⚙️ Cài Đặt' },
];

export const Header: React.FC<HeaderProps> = ({
  username,
  onLogout,
  activeTab = 'dashboard',
  onTabChange,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [showChangePw, setShowChangePw] = useState(false);
  const [pending, setPending] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const session = SessionStore.get();
  const currentUsername = username || session?.username || '';
  const displayName = session?.fullName || currentUsername;
  const roleLabel = session?.role === 'ADMIN' ? 'Quản trị viên' : 'Nhân viên';
  const firstLetter = (displayName || '?').trim().charAt(0).toUpperCase();
  const navItems = NAV.filter((n) => canOpenTab(n.tab));
  const canApprove = canEdit(PERMISSION_TABS.HRM);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Chuông thông báo: số đơn nghỉ phép / đổi ca đang chờ duyệt (người có quyền sửa HRM)
  useEffect(() => {
    if (!canApprove) return;
    const ctrl = new AbortController();
    AxiosClient.get<{ leave: number; shift: number }>(API_ENDPOINTS.HRM.PENDING, undefined, ctrl.signal)
      .then((r) => setPending(r.leave + r.shift))
      .catch(() => { /* bỏ qua */ });
    return () => ctrl.abort();
  }, [canApprove, activeTab]);

  const go = (tab: AppTab) => {
    setIsMobileOpen(false);
    setIsDropdownOpen(false);
    onTabChange?.(tab);
  };

  const navButton = (n: { tab: AppTab; label: string }, mobile = false) => (
    <button
      key={n.tab}
      type="button"
      onClick={() => go(n.tab)}
      aria-current={activeTab === n.tab ? 'page' : undefined}
      className={`xp-nav-link px-3 py-1 rounded-pill fw-bold ${mobile ? 'text-start py-2' : ''} ${activeTab === n.tab ? 'bg-light text-dark shadow-sm' : 'text-secondary'}`}
    >
      {n.label}
    </button>
  );

  return (
    <header className="bg-white shadow-sm px-3 px-md-4 py-2 border-bottom no-print">
      <div className="container-fluid d-flex justify-content-between align-items-center gap-2 px-0">
        <div className="d-flex align-items-center gap-2 gap-md-3 min-w-0">
          <button
            type="button"
            className="btn btn-light btn-sm d-lg-none"
            aria-label="Mở menu"
            aria-expanded={isMobileOpen}
            onClick={() => setIsMobileOpen((v) => !v)}
          >
            ☰
          </button>

          <div className="d-none d-md-flex flex-column border-end pe-3">
            <span className="text-muted" style={{ fontSize: '10px', fontWeight: 'bold' }}>CHI NHÁNH HIỆN TẠI</span>
            <select className="form-select form-select-sm border-0 bg-light fw-bold py-0" style={{ fontSize: '12px', width: '130px' }} aria-label="Chi nhánh">
              <option>VN - Vietnam</option>
            </select>
          </div>

          <div className="d-flex align-items-center gap-2 text-nowrap">
            <div className="bg-dark text-white px-2 py-1 rounded fw-bold small">XP IT</div>
            <span className="fw-bold fs-5 d-none d-sm-inline">Asset Management</span>
          </div>

          <nav className="ms-3 d-none d-lg-flex gap-1 small align-items-center" aria-label="Điều hướng chính">
            {navItems.map((n) => navButton(n))}
          </nav>
        </div>

        <div className="d-flex align-items-center gap-2 gap-md-3">
          <div className="text-end small lh-sm d-none d-sm-block">
            <div className="fw-bold text-dark text-truncate" style={{ maxWidth: 180 }}>{displayName}</div>
            <div className="text-muted" style={{ fontSize: '11px' }}>{roleLabel}</div>
          </div>

          <button
            type="button"
            className="btn btn-light btn-sm rounded-circle position-relative p-2"
            title={canApprove ? `${pending} đơn đang chờ duyệt` : 'Thông báo'}
            aria-label={canApprove ? `${pending} đơn đang chờ duyệt` : 'Thông báo'}
            onClick={() => canApprove && pending > 0 && canOpenTab('department') && go('department')}
          >
            🔔
            {pending > 0 && (
              <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger" style={{ fontSize: 10 }}>
                {pending > 99 ? '99+' : pending}
              </span>
            )}
          </button>

          <div className="position-relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              aria-haspopup="menu"
              aria-expanded={isDropdownOpen}
              aria-label="Tài khoản"
              className="rounded-circle text-white d-flex align-items-center justify-content-center fw-bold shadow-sm border-0"
              style={{ width: '38px', height: '38px', backgroundColor: '#8B5CF6' }}
            >
              {firstLetter}
            </button>

            {isDropdownOpen && (
              <ul className="dropdown-menu show shadow border-0 p-3 position-absolute" role="menu" style={{ width: '260px', borderRadius: '12px', right: 0, top: '100%', marginTop: '8px', zIndex: 1050 }}>
                <li className="text-center pb-3 border-bottom mb-2">
                  <div className="rounded-circle text-white d-flex align-items-center justify-content-center fw-bold mx-auto mb-2" style={{ width: '48px', height: '48px', backgroundColor: '#8B5CF6', fontSize: '18px' }}>
                    {firstLetter}
                  </div>
                  <div className="fw-bold text-dark">{displayName}</div>
                  <div className="text-muted small" style={{ fontSize: '12px' }}>{currentUsername} · {roleLabel}</div>
                </li>
                {canOpenTab('personal') && (
                  <li>
                    <button type="button" role="menuitem" className="dropdown-item rounded py-2 small fw-bold d-flex align-items-center gap-2" onClick={() => go('personal')}>
                      🙍 Trang cá nhân
                    </button>
                  </li>
                )}
                <li>
                  <button type="button" role="menuitem" className="dropdown-item rounded py-2 small fw-bold d-flex align-items-center gap-2" onClick={() => { setIsDropdownOpen(false); setShowChangePw(true); }}>
                    🔑 Đổi mật khẩu
                  </button>
                </li>
                <li>
                  <button type="button" role="menuitem" className="dropdown-item rounded py-2 small text-danger fw-bold d-flex align-items-center gap-2" onClick={() => { setIsDropdownOpen(false); onLogout?.(); }}>
                    🚪 Đăng xuất
                  </button>
                </li>
              </ul>
            )}
          </div>
        </div>
      </div>

      {isMobileOpen && (
        <nav className="xp-mobile-nav d-lg-none d-flex flex-column gap-1 pt-2 mt-2 small" aria-label="Điều hướng chính">
          {navItems.map((n) => navButton(n, true))}
        </nav>
      )}

      {showChangePw && <ChangePasswordModal onClose={() => setShowChangePw(false)} />}
    </header>
  );
};
