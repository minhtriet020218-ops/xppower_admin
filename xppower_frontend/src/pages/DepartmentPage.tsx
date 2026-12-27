import React, { useEffect, useState } from 'react';
import { Header } from '../components/layout/Header';
import { DepartmentLayout, DepartmentSidebar, type SidebarItem } from '../components/layout/DepartmentSidebar';
import { HrmDashboardPage } from './departments/hrm/HrmDashboardPage';
import { HrmStaffPage } from './departments/hrm/HrmStaffPage';
import { HrmAttendancePage } from './departments/hrm/HrmAttendancePage';
import { HrmLeavePage, type LeaveView } from './departments/hrm/HrmLeavePage';
import { HrmPlaceholderPage } from './departments/hrm/HrmEvaluationPage';
import { HrmReportPage } from './departments/hrm/HrmReportPage';
import { CanteenManagementPage } from './departments/canteen/CanteenManagementPage';
import { ProductionDashboardPage } from './departments/productions/ProductionDashboardPage';
import { ProductionAssetMapPage } from './departments/productions/ProductionAssetMapPage';
import { ProductionLinesPage } from './departments/productions/ProductionLinesPage';
import { ProductionStaffPage } from './departments/productions/ProductionStaffPage';
import { HrmService } from '../services/HrmService';
import { canEdit, canView, PERMISSION_TABS } from '../utils/permissions';
import type { PageProps } from '../types/navigation';

export type HrmSubTabType = 'dashboard' | 'staff' | 'attendance' | 'evaluation' | 'leave' | 'report';
export type ProdSubTabType = 'dashboard' | 'lines' | 'map' | 'staff';
type Dept = 'hrm' | 'canteen' | 'productions';

const DEPTS: { key: Dept; label: string; tab: (typeof PERMISSION_TABS)[keyof typeof PERMISSION_TABS] }[] = [
  { key: 'hrm', label: '🏢 HRM (Nhân sự)', tab: PERMISSION_TABS.HRM },
  { key: 'canteen', label: '🍽️ Canteen (Căng tin)', tab: PERMISSION_TABS.CANTEEN },
  { key: 'productions', label: '⚙️ Productions (Sản xuất)', tab: PERMISSION_TABS.PRODUCTION },
];

/** Nhớ vị trí đang xem trong phiên (chuyển tab khác rồi quay lại vẫn đúng chỗ) */
const remember = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  const v = sessionStorage.getItem(key);
  return (allowed as readonly string[]).includes(v ?? '') ? (v as T) : fallback;
};

export const DepartmentPage: React.FC<PageProps> = ({ onLogout, onTabChange }) => {
  const depts = DEPTS.filter((d) => canView(d.tab));
  const [activeDept, setActiveDeptState] = useState<Dept>(() => remember('dept', depts.map((d) => d.key), depts[0]?.key ?? 'hrm'));
  const [hrmSubTab, setHrmSubTabState] = useState<HrmSubTabType>(() =>
    remember('dept.hrm', ['dashboard', 'staff', 'attendance', 'evaluation', 'leave', 'report'] as const, 'dashboard'));
  const [prodSubTab, setProdSubTabState] = useState<ProdSubTabType>(() =>
    remember('dept.prod', ['dashboard', 'lines', 'map', 'staff'] as const, 'dashboard'));
  const [leaveView, setLeaveViewState] = useState<LeaveView>(() => remember('dept.leave', ['leave', 'shift'] as const, 'leave'));
  const [pending, setPending] = useState({ leave: 0, shift: 0 });

  const setActiveDept = (d: Dept) => { setActiveDeptState(d); sessionStorage.setItem('dept', d); };
  const setHrmSubTab = (t: HrmSubTabType) => { setHrmSubTabState(t); sessionStorage.setItem('dept.hrm', t); };
  const setLeaveView = (v: LeaveView) => { setLeaveViewState(v); sessionStorage.setItem('dept.leave', v); };
  const setProdSubTab = (t: ProdSubTabType) => { setProdSubTabState(t); sessionStorage.setItem('dept.prod', t); };

  // Bấm đơn trong chuông thông báo (Header) khi đang ở sẵn trang Bộ phận
  useEffect(() => {
    const open = (e: Event) => {
      setActiveDeptState('hrm');
      setHrmSubTabState('leave');
      setLeaveViewState((e as CustomEvent<LeaveView>).detail);
    };
    window.addEventListener('xp:open-requests', open);
    return () => window.removeEventListener('xp:open-requests', open);
  }, []);

  /** Sau khi duyệt: cập nhật badge ở sidebar và chuông trên Header */
  const handlePendingChanged = (c: { leave: number; shift: number }) => {
    setPending(c);
    window.dispatchEvent(new CustomEvent('xp:pending-changed', { detail: c }));
  };

  // Số đơn chờ duyệt cho badge trên sidebar HRM
  useEffect(() => {
    if (activeDept !== 'hrm' || !canView(PERMISSION_TABS.HRM)) return;
    const ctrl = new AbortController();
    HrmService.getPendingCounts().then((p) => { if (!ctrl.signal.aborted) setPending(p); }).catch(() => { /* bỏ qua */ });
    return () => ctrl.abort();
  }, [activeDept, hrmSubTab]);

  const hrmItems: SidebarItem<HrmSubTabType>[] = [
    { key: 'dashboard', label: 'Dashboard', icon: '📊' },
    { key: 'staff', label: 'Quản Lý Nhân Sự', icon: '👥' },
    { key: 'attendance', label: 'Chấm Công', icon: '⏰' },
    { key: 'leave', label: 'Nghỉ Phép & Đổi Ca', icon: '📅', badge: pending.leave + pending.shift },
    { key: 'evaluation', label: 'Đánh Giá', icon: '⭐' },
    { key: 'report', label: 'Báo Cáo', icon: '📋' },
  ];
  const prodItems: SidebarItem<ProdSubTabType>[] = [
    { key: 'dashboard', label: 'Dashboard', icon: '📊' },
    { key: 'lines', label: 'Production Lines', icon: '🏭' },
    { key: 'map', label: 'Sơ đồ quản lý tài sản line', icon: '🌳' },
    { key: 'staff', label: 'Quản lý nhân sự', icon: '👥' },
  ];

  const hrmEditable = canEdit(PERMISSION_TABS.HRM);
  const openLeave = (view: LeaveView) => { setLeaveView(view); setHrmSubTab('leave'); };

  return (
    <div className="bg-light min-vh-100 font-sans">
      <Header onLogout={onLogout} activeTab="department" onTabChange={onTabChange} />

      {/* Thanh chọn nhanh bộ phận */}
      <div className="bg-white border-bottom px-3 px-md-4 py-2 d-flex flex-wrap gap-2 align-items-center shadow-sm no-print">
        <span className="fw-bold text-muted small">KHU VỰC BỘ PHẬN:</span>
        {depts.map((d) => (
          <button
            key={d.key}
            type="button"
            className={`btn btn-sm px-3 fw-bold rounded-pill ${activeDept === d.key ? 'btn-primary' : 'btn-light'}`}
            aria-pressed={activeDept === d.key}
            onClick={() => setActiveDept(d.key)}
          >
            {d.label}
          </button>
        ))}
      </div>

      {depts.length === 0 && <div className="alert alert-warning m-4">Bạn chưa được cấp quyền xem bộ phận nào.</div>}

      {activeDept === 'hrm' && canView(PERMISSION_TABS.HRM) && (
        <DepartmentLayout sidebar={<DepartmentSidebar title="HRM" icon="🏢" items={hrmItems} active={hrmSubTab} onSelect={setHrmSubTab} />}>
          {hrmSubTab === 'dashboard' && <HrmDashboardPage onNavigate={setHrmSubTab} onOpenRequests={openLeave} />}
          {hrmSubTab === 'staff' && <HrmStaffPage onNavigate={setHrmSubTab} canEdit={hrmEditable} pendingShift={pending.shift} onOpenShiftRequests={() => openLeave('shift')} />}
          {hrmSubTab === 'attendance' && <HrmAttendancePage canEdit={hrmEditable} />}
          {hrmSubTab === 'leave' && <HrmLeavePage canEdit={hrmEditable} view={leaveView} onViewChange={setLeaveView} onChanged={handlePendingChanged} />}
          {hrmSubTab === 'evaluation' && <HrmPlaceholderPage title="Đánh Giá Nhân Sự" icon="⭐" onNavigate={setHrmSubTab} />}
          {hrmSubTab === 'report' && <HrmReportPage />}
        </DepartmentLayout>
      )}

      {activeDept === 'canteen' && canView(PERMISSION_TABS.CANTEEN) && (
        <CanteenManagementPage canEdit={canEdit(PERMISSION_TABS.CANTEEN)} />
      )}

      {activeDept === 'productions' && canView(PERMISSION_TABS.PRODUCTION) && (
        <DepartmentLayout sidebar={<DepartmentSidebar title="Productions" icon="🏭" items={prodItems} active={prodSubTab} onSelect={setProdSubTab} />}>
          {prodSubTab === 'dashboard' && <ProductionDashboardPage onNavigate={setProdSubTab} />}
          {prodSubTab === 'lines' && <ProductionLinesPage />}
          {prodSubTab === 'map' && <ProductionAssetMapPage />}
          {prodSubTab === 'staff' && <ProductionStaffPage />}
        </DepartmentLayout>
      )}
    </div>
  );
};