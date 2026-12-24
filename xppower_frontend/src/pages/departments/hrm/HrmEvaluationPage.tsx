import React from 'react';
import type { HrmSubTabType } from '../../DepartmentPage';

interface HrmPlaceholderPageProps {
  title: string;
  icon: string;
  onNavigate: (tab: HrmSubTabType) => void;
}

/** Trang chờ cho tính năng chưa làm (Đánh giá nhân sự). Sidebar do DepartmentPage hiển thị. */
export const HrmPlaceholderPage: React.FC<HrmPlaceholderPageProps> = ({ title, icon, onNavigate }) => (
  <div className="d-flex flex-column align-items-center justify-content-center text-center py-5">
    <div className="card border-0 shadow-sm p-5 rounded-4 bg-white" style={{ maxWidth: '600px', width: '100%' }}>
      <div className="fs-1 mb-3" aria-hidden="true">{icon}</div>
      <h3 className="fw-bold text-dark mb-2">{title}</h3>
      <p className="text-muted mb-4">Tính năng này đang được phát triển và sẽ sớm ra mắt trong các phiên bản cập nhật tiếp theo của hệ thống HRM.</p>
      <div className="d-flex justify-content-center gap-3 flex-wrap">
        <button className="btn btn-primary fw-bold px-4 rounded-pill" onClick={() => onNavigate('dashboard')}>Về Dashboard</button>
        <button className="btn btn-outline-secondary fw-bold px-4 rounded-pill" onClick={() => onNavigate('staff')}>Quản lý Nhân sự</button>
      </div>
    </div>
  </div>
);
