import React from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement } from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { HrmService } from '../../../services/HrmService';
import { useApi } from '../../../hooks/useApi';
import type { HrmSubTabType } from '../../DepartmentPage';
import type { LeaveView } from './HrmLeavePage';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

interface HrmDashboardPageProps {
  onNavigate: (tab: HrmSubTabType) => void;
  onOpenRequests?: (view: LeaveView) => void;
}

export const HrmDashboardPage: React.FC<HrmDashboardPageProps> = ({ onNavigate, onOpenRequests }) => {
  const { data: stats, error, loading, reload } = useApi(() => HrmService.getStats(), []);

  if (!stats) {
    return (
      <div className="d-flex flex-column justify-content-center align-items-center py-5 gap-3">
        {error ? (
          <>
            <div className="alert alert-danger m-0">Không thể tải thống kê HRM: {error}</div>
            <button type="button" className="btn btn-primary btn-sm" onClick={reload}>Thử lại</button>
          </>
        ) : (
          <div className="d-flex align-items-center"><div className="spinner-border text-primary" role="status" /><span className="ms-2 fw-bold text-muted">Đang tải dữ liệu nhân sự từ Database...</span></div>
        )}
      </div>
    );
  }

  // Biểu đồ cột (Nhân viên theo phòng ban)
  const barData = {
    labels: stats.departmentDistribution.map((d) => d.name),
    datasets: [{ label: 'Số lượng nhân viên', data: stats.departmentDistribution.map((d) => d.count), backgroundColor: '#3B82F6', borderRadius: 6 }],
  };

  // Biểu đồ tròn (Phân bổ ca làm việc)
  const shiftData = {
    labels: stats.shiftDistribution.map((s) => s.shift),
    datasets: [{ data: stats.shiftDistribution.map((s) => s.count), backgroundColor: ['#10B981', '#F59E0B', '#EF4444', '#6366F1', '#EC4899', '#14B8A6', '#94A3B8', '#8B5CF6'] }],
  };

  const card = (bg: string, title: string, value: React.ReactNode, sub: string, onClick?: () => void, icon?: string) => (
    <div
      className="card border-0 shadow-sm text-white p-3 rounded-4 position-relative overflow-hidden h-100"
      style={{ background: bg, minHeight: '130px', cursor: onClick ? 'pointer' : undefined }}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => { if (onClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(); } }}
    >
      <div className="small text-white-50 fw-bold">{title}</div>
      <div className="fs-2 fw-bold my-2">{value}</div>
      <div className="small text-white-50">{sub}</div>
      {icon && <span className="position-absolute bottom-0 end-0 p-3 fs-1 opacity-25" aria-hidden="true">{icon}</span>}
    </div>
  );

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <h2 className="fs-3 fw-bold text-dark m-0">Dashboard Nhân Sự (HRM)</h2>
        <button className="btn btn-primary btn-sm d-flex align-items-center gap-2 px-3 py-2 fw-bold shadow-sm" style={{ backgroundColor: '#0284c7' }} onClick={reload} disabled={loading}>
          🔄 {loading ? 'Đang tải...' : 'Làm mới số liệu'}
        </button>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-2">{card('linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)', 'Tổng Nhân Viên (DB)', stats.totalStaff, 'Đang lưu trữ')}</div>
        <div className="col-6 col-xl-2">{card('#d97706', 'Quên Chấm Vào', stats.forgotCheckIn, 'Tháng này', () => onNavigate('attendance'))}</div>
        <div className="col-6 col-xl-2">{card('#dc2626', 'Quên Chấm Ra', stats.forgotCheckOut, 'Tháng này', () => onNavigate('attendance'))}</div>
        <div className="col-6 col-xl-2">{card('#0891b2', 'Đơn Nghỉ Chờ Duyệt', stats.pendingLeave, 'Bấm để duyệt', () => onOpenRequests?.('leave'), '📅')}</div>
        <div className="col-6 col-xl-2">{card('#7c3aed', 'Đổi Ca Chờ Duyệt', stats.pendingShiftChanges, 'Bấm để duyệt', () => onOpenRequests?.('shift'), '🔄')}</div>
        <div className="col-6 col-xl-2">{card('#059669', 'Quản Lý Nhân Viên', <span className="fs-6">Gán ca • Thêm sửa xóa</span>, 'Mở danh sách nhân sự', () => onNavigate('staff'), '👥')}</div>
      </div>

      <div className="row g-4">
        <div className="col-12 col-lg-6">
          <div className="card border-0 shadow-sm p-4 rounded-4 h-100 bg-white">
            <h5 className="fw-bold text-secondary mb-3">📊 Nhân Viên Theo Phòng Ban</h5>
            <div style={{ height: '320px' }}>
              <Bar data={barData} aria-label="Biểu đồ nhân viên theo phòng ban" options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }} />
            </div>
          </div>
        </div>
        <div className="col-12 col-lg-6">
          <div className="card border-0 shadow-sm p-4 rounded-4 h-100 bg-white">
            <h5 className="fw-bold text-secondary mb-3">🕒 Phân Bổ Ca Làm Việc</h5>
            <div style={{ height: '320px' }} className="d-flex justify-content-center">
              <Doughnut data={shiftData} aria-label="Biểu đồ phân bổ ca" options={{ maintainAspectRatio: false }} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
