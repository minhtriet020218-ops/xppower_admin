import React, { useState, useEffect, useRef } from 'react';
import type { AppTab } from '../../types/navigation';
import { SessionStore } from '../../services/SessionStore';
import { AxiosClient } from '../../services/api/AxiosClient';
import { API_ENDPOINTS } from '../../services/api/Endpoints';
import { HrmService } from '../../services/HrmService';
import { PersonalService } from '../../services/PersonalService';
import type { RequestStatus } from '../../dtos/PersonalDTO';
import { useApi } from '../../hooks/useApi';
import { canEdit, canOpenTab, PERMISSION_TABS } from '../../utils/permissions';
import { formatDateTime, formatDateVN } from '../../utils/personalDate';
import { ChangePasswordModal } from '../common/ChangePasswordModal';
import { StatusBadge } from '../personal/StatusBadge';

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

type RequestKind = 'leave' | 'shift';
interface BellItem { key: string; kind: RequestKind; title: string; detail: string; note?: string | null; status: RequestStatus; createdAt: string }

const BELL_LIMIT = 8;
const dateRange = (from: string, to: string) => (from === to ? formatDateVN(from) : `${formatDateVN(from)} - ${formatDateVN(to)}`);

/** ADMIN: mọi đơn đang chờ duyệt. USER: các đơn của chính mình kèm kết quả duyệt. Mới nhất ở trên. */
async function loadBellItems(canApprove: boolean): Promise<BellItem[]> {
  const pendingOnly = { status: 'Chờ duyệt' };
  const [leaves, shifts] = canApprove
    ? await Promise.all([HrmService.getLeaveRequests(pendingOnly), HrmService.getShiftChanges(pendingOnly)])
    : await Promise.all([PersonalService.getLeaveRequests(), PersonalService.getShiftChanges()]);
  const who = (r: object) => (canApprove && 'fullName' in r ? `${String(r.fullName)}: ` : '');
  return [
    ...leaves.map((r): BellItem => ({
      key: `leave-${r.id}`, kind: 'leave', title: `${who(r)}${r.leaveType}`, detail: `${dateRange(r.fromDate, r.toDate)} · ${r.duration}`,
      note: r.reviewNote, status: r.status, createdAt: r.createdAt,
    })),
    ...shifts.map((r): BellItem => ({
      key: `shift-${r.id}`, kind: 'shift', title: `${who(r)}Đổi ca`, detail: `${r.currentShift} → ${r.desiredShift}`,
      note: r.reviewNote, status: r.status, createdAt: r.createdAt,
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Khung mở ra khi bấm chuông (chỉ gọi API lúc mở) */
const BellPanel: React.FC<{ canApprove: boolean; onOpen: (kind: RequestKind) => void }> = ({ canApprove, onOpen }) => {
  const { data, error, loading, reload } = useApi(() => loadBellItems(canApprove), [canApprove]);
  const items = data ?? [];
  return (
    <div className="bg-white shadow rounded-3 border position-absolute" role="dialog" aria-label="Thông báo" style={{ width: 'min(360px, calc(100vw - 32px))', right: 0, top: '100%', marginTop: 8, zIndex: 1050 }}>
      <div className="fw-bold px-3 py-2 border-bottom">{canApprove ? 'Đơn đang chờ duyệt' : 'Đơn của tôi'}{canApprove && items.length > 0 ? ` (${items.length})` : ''}</div>
      <div style={{ maxHeight: 380, overflowY: 'auto' }}>
        {loading && !data && <div className="text-muted small px-3 py-4 text-center">Đang tải...</div>}
        {error && (
          <div className="small px-3 py-3 text-danger">
            {error} <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={reload}>Thử lại</button>
          </div>
        )}
        {data && !error && items.length === 0 && (
          <div className="text-muted small px-3 py-4 text-center">{canApprove ? 'Không có đơn nào đang chờ duyệt.' : 'Bạn chưa gửi đơn nghỉ phép hay đổi ca nào.'}</div>
        )}
        {items.slice(0, BELL_LIMIT).map((it) => (
          <button key={it.key} type="button" className="dropdown-item px-3 py-2 border-bottom text-wrap" onClick={() => onOpen(it.kind)}>
            <span className="d-flex justify-content-between align-items-start gap-2">
              <span className="fw-bold small">{it.kind === 'leave' ? '📅' : '🔄'} {it.title}</span>
              {!canApprove && <StatusBadge status={it.status} />}
            </span>
            <span className="d-block small">{it.detail}</span>
            {!canApprove && it.note && <span className="d-block small text-secondary">Ghi chú: {it.note}</span>}
            <span className="d-block text-muted" style={{ fontSize: 11 }}>Gửi lúc {formatDateTime(it.createdAt)}</span>
          </button>
        ))}
      </div>
      <div className="d-flex border-top">
        {canApprove ? (
          <>
            <button type="button" className="btn btn-sm btn-link flex-fill text-decoration-none fw-bold" onClick={() => onOpen('leave')}>Đơn nghỉ phép</button>
            <button type="button" className="btn btn-sm btn-link flex-fill text-decoration-none fw-bold" onClick={() => onOpen('shift')}>Yêu cầu đổi ca</button>
          </>
        ) : (
          <button type="button" className="btn btn-sm btn-link flex-fill text-decoration-none fw-bold" onClick={() => onOpen('leave')}>Mở Trang cá nhân</button>
        )}
      </div>
    </div>
  );
};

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
  const [isBellOpen, setIsBellOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);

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
      if (bellRef.current && !bellRef.current.contains(event.target as Node)) setIsBellOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setIsDropdownOpen(false); setIsBellOpen(false); }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  // Chuông thông báo: số đơn nghỉ phép / đổi ca đang chờ duyệt (người có quyền sửa HRM)
  useEffect(() => {
    if (!canApprove) return;
    const ctrl = new AbortController();
    AxiosClient.get<{ leave: number; shift: number }>(API_ENDPOINTS.HRM.PENDING, undefined, ctrl.signal)
      .then((r) => setPending(r.leave + r.shift))
      .catch(() => { /* bỏ qua */ });
    // Trang Nghỉ Phép & Đổi Ca báo số đơn còn lại ngay sau khi duyệt
    const onChanged = (e: Event) => {
      const c = (e as CustomEvent<{ leave: number; shift: number }>).detail;
      ctrl.abort();
      setPending(c.leave + c.shift);
    };
    window.addEventListener('xp:pending-changed', onChanged);
    return () => { ctrl.abort(); window.removeEventListener('xp:pending-changed', onChanged); };
  }, [canApprove, activeTab, isBellOpen]);

  const go = (tab: AppTab) => {
    setIsMobileOpen(false);
    setIsDropdownOpen(false);
    onTabChange?.(tab);
  };

  /** Từ chuông: ADMIN sang HRM > Nghỉ Phép & Đổi Ca (đúng tab), USER sang Trang cá nhân */
  const openRequests = (kind: RequestKind) => {
    setIsBellOpen(false);
    if (!canApprove) { go('personal'); return; }
    // DepartmentPage đọc các khoá này khi mở; nếu đang mở sẵn thì nghe sự kiện bên dưới
    sessionStorage.setItem('dept', 'hrm');
    sessionStorage.setItem('dept.hrm', 'leave');
    sessionStorage.setItem('dept.leave', kind);
    go('department');
    window.dispatchEvent(new CustomEvent('xp:open-requests', { detail: kind }));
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

        <div className="d-flex align-items-center gap-2 gap-md-3 position-relative">
          <div className="text-end small lh-sm d-none d-sm-block">
            <div className="fw-bold text-dark text-truncate" style={{ maxWidth: 180 }}>{displayName}</div>
            <div className="text-muted" style={{ fontSize: '11px' }}>{roleLabel}</div>
          </div>

          <div ref={bellRef}>
            <button
              type="button"
              className="btn btn-light btn-sm rounded-circle position-relative p-2"
              title={canApprove ? `${pending} đơn đang chờ duyệt` : 'Thông báo'}
              aria-label={canApprove ? `${pending} đơn đang chờ duyệt` : 'Thông báo'}
              aria-haspopup="dialog"
              aria-expanded={isBellOpen}
              onClick={() => { setIsDropdownOpen(false); setIsBellOpen((v) => !v); }}
            >
              🔔
              {pending > 0 && (
                <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger" style={{ fontSize: 10 }}>
                  {pending > 99 ? '99+' : pending}
                </span>
              )}
            </button>
            {isBellOpen && <BellPanel canApprove={canApprove} onOpen={openRequests} />}
          </div>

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