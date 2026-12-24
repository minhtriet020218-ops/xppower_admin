import React from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement } from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { Header } from '../components/layout/Header';
import { DashboardService } from '../services/DashboardService';
import { useApi } from '../hooks/useApi';
import type { PageProps } from '../types/navigation';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

export const DashboardPage: React.FC<PageProps> = ({ onLogout, onTabChange }) => {
  const { data, error, loading, reload } = useApi(() => DashboardService.getStats(), []);

  if (!data) {
    return (
      <div className="bg-light min-vh-100 font-sans">
        <Header onLogout={onLogout} activeTab="dashboard" onTabChange={onTabChange} />
        <div className="d-flex flex-column justify-content-center align-items-center py-5 gap-3">
          {error ? (
            <>
              <div className="alert alert-danger m-0" role="alert">Không tải được thống kê: {error}</div>
              <button type="button" className="btn btn-primary btn-sm" onClick={reload}>Thử lại</button>
            </>
          ) : (
            <div className="spinner-border text-success" role="status"><span className="visually-hidden">Đang tải...</span></div>
          )}
        </div>
      </div>
    );
  }

  const barData = {
    labels: data.departmentDistribution?.map((d) => d.name) || [],
    datasets: [{
      label: 'Số lượng tài sản',
      data: data.departmentDistribution?.map((d) => d.count) || [],
      backgroundColor: '#3B82F6',
      borderRadius: 4,
    }],
  };

  const statusData = {
    labels: data.statusDistribution?.map((s) => s.status) || [],
    datasets: [{
      data: data.statusDistribution?.map((s) => s.count) || [],
      backgroundColor: ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d', '#ffc658'],
    }],
  };

  const typeData = {
    labels: data.typeDistribution?.map((t) => t.type) || [],
    datasets: [{
      data: data.typeDistribution?.map((t) => t.count) || [],
      backgroundColor: ['#10B981', '#EF4444', '#F59E0B', '#6366F1', '#EC4899', '#8B5CF6', '#14B8A6', '#F97316'],
    }],
  };

  const usageRate = data.totalAssets ? Math.round((data.activeAssets / data.totalAssets) * 100) : 0;

  return (
    <div className="bg-light min-vh-100 font-sans">
      <Header onLogout={onLogout} activeTab="dashboard" onTabChange={onTabChange} />

      <main className="container-fluid px-3 px-md-4 py-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
          <div>
            <h2 className="fs-4 fw-bold text-dark m-0">📊 Dashboard Tổng Quan</h2>
            <p className="text-muted small m-0">Thống kê tài sản IT theo bộ phận, trạng thái và loại thiết bị</p>
          </div>
          <button type="button" className="btn btn-outline-primary btn-sm fw-bold" onClick={reload} disabled={loading}>
            {loading ? 'Đang tải...' : '🔄 Làm mới'}
          </button>
        </div>

        {/* Charts Grid */}
        <div className="row g-4 mb-4">
          <div className="col-12 col-lg-6">
            <div className="card border-0 shadow-sm h-100 p-3">
              <h3 className="fs-6 text-center mb-3 fw-bold text-secondary">
                📊 Bộ phận được cấp ({data.departmentDistribution?.length || 0} bộ phận)
              </h3>
              {/* Khung có thanh cuộn dọc khi danh sách dài */}
              <div style={{ maxHeight: '720px', overflowY: 'auto', overflowX: 'hidden', paddingRight: '10px' }}>
                {/* Chiều cao động: mỗi bộ phận ~25px để không bị dính chữ */}
                <div style={{ height: `${Math.max(350, (data.departmentDistribution?.length || 0) * 25)}px` }}>
                  <Bar
                    data={barData}
                    aria-label="Biểu đồ số tài sản theo bộ phận"
                    options={{ indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-6 d-flex flex-column gap-4">
            <div className="card border-0 shadow-sm p-3">
              <h3 className="fs-6 text-center mb-2 fw-bold text-secondary">📈 Trạng thái tài sản</h3>
              <div style={{ height: '360px' }} className="d-flex justify-content-center">
                <Doughnut data={statusData} aria-label="Biểu đồ trạng thái tài sản" options={{ maintainAspectRatio: false }} />
              </div>
            </div>
            <div className="card border-0 shadow-sm p-3">
              <h3 className="fs-6 text-center mb-2 fw-bold text-secondary">🔧 Loại thiết bị (Category)</h3>
              <div style={{ height: '360px' }} className="d-flex justify-content-center">
                <Doughnut data={typeData} aria-label="Biểu đồ loại thiết bị" options={{ maintainAspectRatio: false }} />
              </div>
            </div>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="row g-3 mt-1">
          <div className="col-6 col-xl-3">
            <div className="card border border-info bg-info-subtle text-center p-3 shadow-sm h-100">
              <div className="fs-3 fw-bold text-info-emphasis">{data.totalAssets}</div>
              <div className="small text-info-emphasis fw-semibold">Tổng tài sản</div>
            </div>
          </div>
          <div className="col-6 col-xl-3">
            <div className="card border border-success bg-success-subtle text-center p-3 shadow-sm h-100">
              <div className="fs-3 fw-bold text-success-emphasis">{data.activeAssets} <span className="fs-6">({usageRate}%)</span></div>
              <div className="small text-success-emphasis fw-semibold">Tài sản hoạt động</div>
            </div>
          </div>
          <div className="col-6 col-xl-3">
            <div className="card border border-warning bg-warning-subtle text-center p-3 shadow-sm h-100">
              <div className="fs-3 fw-bold text-warning-emphasis">{data.departmentsCount}</div>
              <div className="small text-warning-emphasis fw-semibold">Bộ phận</div>
            </div>
          </div>
          <div className="col-6 col-xl-3">
            <div className="card border border-danger bg-danger-subtle text-center p-3 shadow-sm h-100">
              <div className="fs-3 fw-bold text-danger-emphasis">{data.deviceTypesCount}</div>
              <div className="small text-danger-emphasis fw-semibold">Loại thiết bị</div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
