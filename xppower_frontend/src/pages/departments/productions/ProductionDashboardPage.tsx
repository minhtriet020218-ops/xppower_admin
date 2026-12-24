import React from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement } from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { ProductionService } from '../../../services/ProductionService';
import { useApi } from '../../../hooks/useApi';
import type { ProdSubTabType } from '../../DepartmentPage';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

interface ProductionDashboardPageProps {
  onNavigate: (tab: ProdSubTabType) => void;
}

export const ProductionDashboardPage: React.FC<ProductionDashboardPageProps> = ({ onNavigate }) => {
  // Trước đây lỗi API thì hiện số liệu giả (161 lines / 825 thiết bị) => dễ hiểu nhầm. Nay báo lỗi rõ ràng.
  const { data: stats, error, loading, reload } = useApi(() => ProductionService.getStats(), []);

  if (!stats) {
    return (
      <div className="d-flex flex-column justify-content-center align-items-center py-5 gap-3">
        {error ? (
          <>
            <div className="alert alert-danger m-0">Không tải được thống kê Productions: {error}</div>
            <button className="btn btn-primary btn-sm" onClick={reload}>Thử lại</button>
          </>
        ) : <div className="spinner-border text-primary" role="status" />}
      </div>
    );
  }

  // Dữ liệu cho Bar Chart (Top Lines)
  const barColors = ['#EB4D4B', '#F0932B', '#BADC58', '#6AB04C', '#2ED573', '#2EC4B6', '#487EB0', '#6C5CE7', '#A55EEA', '#E056FD'];
  const barData = {
    labels: stats.topLines.map(item => item.name),
    datasets: [{
      label: 'Số lượng thiết bị',
      data: stats.topLines.map(item => item.count),
      backgroundColor: barColors.slice(0, stats.topLines.length),
      borderRadius: 6,
    }]
  };

  // Dữ liệu cho Doughnut Chart (Cơ cấu loại thiết bị)
  const doughnutColors = ['#EB4D4B', '#F0932B', '#BADC58', '#2ED573', '#487EB0', '#6C5CE7', '#E056FD', '#FF7979', '#F9CA24'];
  const doughnutData = {
    labels: stats.categoryDistribution.map(item => item.category),
    datasets: [{
      data: stats.categoryDistribution.map(item => item.count),
      backgroundColor: doughnutColors.slice(0, stats.categoryDistribution.length),
      borderWidth: 2,
    }]
  };

  return (
    <>
        {/* Header Title */}
        <div className="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h2 className="fs-4 fw-bold text-dark m-0 d-flex align-items-center gap-2">
              📊 Productions Dashboard
            </h2>
            <div className="text-muted small">Tổng quan lines, thiết bị theo line và theo loại thiết bị</div>
          </div>
          <div className="d-flex gap-2">
            <button className="btn btn-outline-primary btn-sm fw-bold" onClick={() => onNavigate('map')}>🌳 Sơ đồ line</button>
            <button className="btn btn-primary btn-sm d-flex align-items-center gap-1 px-3 py-2 fw-bold rounded-2 shadow-sm" onClick={reload} disabled={loading} style={{ backgroundColor: '#0EA5E9' }}>
              🔄 {loading ? 'Đang tải...' : 'Tải lại'}
            </button>
          </div>
        </div>

        {/* 3 THẺ METRIC CARDS ĐÚNG THEO ẢNH MẪU */}
        <div className="row g-3 mb-4">
          <div className="col-12 col-md-4">
            <div className="card border-0 shadow-sm p-3 rounded-4" role="button" onClick={() => onNavigate('lines')} style={{ backgroundColor: '#E0F2FE' }}>
              <div className="d-flex align-items-center gap-2 mb-2">
                <span className="fs-4">🏭</span>
                <span className="fw-bold text-secondary small">Tổng Lines</span>
              </div>
              <div className="fs-2 fw-bold text-dark">{stats.totalLines}</div>
            </div>
          </div>
          <div className="col-12 col-md-4">
            <div className="card border-0 shadow-sm p-3 rounded-4" style={{ backgroundColor: '#DCFCE7' }}>
              <div className="d-flex align-items-center gap-2 mb-2">
                <span className="fs-4">🖥️</span>
                <span className="fw-bold text-secondary small">Tổng Thiết Bị</span>
              </div>
              <div className="fs-2 fw-bold text-success-emphasis">{stats.totalDevices}</div>
            </div>
          </div>
          <div className="col-12 col-md-4">
            <div className="card border-0 shadow-sm p-3 rounded-4" style={{ backgroundColor: '#FEE2E2' }}>
              <div className="d-flex align-items-center gap-2 mb-2">
                <span className="fs-4">🧩</span>
                <span className="fw-bold text-secondary small">Loại Thiết Bị</span>
              </div>
              <div className="fs-2 fw-bold text-danger-emphasis">{stats.totalCategories}</div>
            </div>
          </div>
        </div>

        {/* CẶP BIỂU ĐỒ BAR CHART VÀ DOUGHNUT CHART [Cấu hình chuẩn theo ảnh] */}
        <div className="row g-4">
          {/* Cột trái: Top Lines theo số lượng thiết bị */}
          <div className="col-12 col-xl-7">
            <div className="card border-0 shadow-sm p-4 rounded-4 bg-white h-100">
              <h5 className="fs-6 fw-bold text-dark mb-4">Top Lines theo số lượng thiết bị</h5>
              <div style={{ height: '420px' }}>
                <Bar 
                  data={barData} 
                  options={{ 
                    responsive: true, 
                    maintainAspectRatio: false,
                    plugins: {
                      legend: { display: false }
                    },
                    scales: {
                      y: { beginAtZero: true, grid: { color: '#F1F5F9' } },
                      x: { grid: { display: false } }
                    }
                  }} 
                />
              </div>
            </div>
          </div>

          {/* Cột phải: Cơ cấu theo loại thiết bị */}
          <div className="col-12 col-xl-5">
            <div className="card border-0 shadow-sm p-4 rounded-4 bg-white h-100">
              <h5 className="fs-6 fw-bold text-dark mb-3">Cơ cấu theo loại thiết bị</h5>
              <div style={{ height: '360px' }} className="d-flex justify-content-center">
                <Doughnut 
                  data={doughnutData} 
                  options={{ 
                    responsive: true, 
                    maintainAspectRatio: false,
                    plugins: {
                      legend: { 
                        position: 'bottom',
                        labels: { boxWidth: 12, padding: 10, font: { size: 10 } }
                      }
                    },
                    cutout: '65%'
                  }} 
                />
              </div>
            </div>
          </div>
        </div>
    </>
  );
};
