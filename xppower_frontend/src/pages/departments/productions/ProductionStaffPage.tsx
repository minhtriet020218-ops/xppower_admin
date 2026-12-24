import React, { useMemo, useState } from 'react';
import { DepartmentService } from '../../../services/DepartmentService';
import { useApi } from '../../../hooks/useApi';
import { usePagination } from '../../../hooks/usePagination';
import { Pagination } from '../../../components/common/Pagination';
import { normalizeShift, UNASSIGNED_SHIFT } from '../../../components/personal/constants';
import { displayDate } from '../../../utils/personalDate';
import { downloadCsv } from '../../../utils/csv';

/** Nhân sự khối sản xuất (chỉ xem). Thêm / sửa / gán ca thực hiện ở HRM. */
export const ProductionStaffPage: React.FC = () => {
  const { data, loading, error, reload } = useApi(() => DepartmentService.getStaffList(), []);
  const staff = useMemo(() => data ?? [], [data]);
  const departments = useMemo(() => Array.from(new Set(staff.map((s) => s.department).filter(Boolean))).sort(), [staff]);
  const defaultDept = departments.find((d) => /production/i.test(d)) ?? '';
  const [dept, setDept] = useState<string | null>(null); // null = mặc định (khối Production)
  const [keyword, setKeyword] = useState('');
  const activeDept = dept ?? defaultDept;

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return staff.filter((s) => (!activeDept || s.department === activeDept)
      && (!kw || s.staffCode.toLowerCase().includes(kw) || s.fullName.toLowerCase().includes(kw) || (s.position || '').toLowerCase().includes(kw)));
  }, [staff, activeDept, keyword]);

  const byShift = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach((s) => { const k = normalizeShift(s.shift) || UNASSIGNED_SHIFT; m.set(k, (m.get(k) ?? 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const { currentPage, setCurrentPage, itemsPerPage, setItemsPerPage, paginatedItems } = usePagination(filtered, 50);

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <div>
          <h2 className="fs-4 fw-bold text-dark m-0">👥 Nhân sự sản xuất</h2>
          <div className="text-muted small">Chỉ xem — thêm/sửa/gán ca tại HRM › Quản Lý Nhân Sự</div>
        </div>
        <div className="d-flex gap-2">
          <button className="btn btn-success btn-sm fw-bold" disabled={filtered.length === 0}
            onClick={() => downloadCsv('Nhan_su_san_xuat.csv', ['Mã NV', 'Họ tên', 'Chức vụ', 'Phòng ban', 'Ca', 'Ngày vào làm'], filtered.map((s) => [s.staffCode, s.fullName, s.position, s.department, s.shift, s.hireDate]))}>
            📥 CSV
          </button>
          <button className="btn btn-primary btn-sm fw-bold" onClick={reload} disabled={loading}>🔄 Tải lại</button>
        </div>
      </div>

      <div className="card border-0 shadow-sm rounded-4 bg-white p-3 mb-3">
        <div className="row g-2 align-items-end">
          <div className="col-12 col-md-4">
            <label className="form-label small fw-bold text-secondary" htmlFor="ps-dept">Phòng ban</label>
            <select id="ps-dept" className="form-select form-select-sm" value={activeDept} onChange={(e) => { setDept(e.target.value); setCurrentPage(1); }}>
              <option value="">Tất cả phòng ban</option>
              {departments.map((d) => <option key={d}>{d}</option>)}
            </select>
          </div>
          <div className="col-12 col-md-5">
            <label className="form-label small fw-bold text-secondary" htmlFor="ps-q">Tìm nhân viên</label>
            <input id="ps-q" type="search" className="form-control form-control-sm" value={keyword} onChange={(e) => { setKeyword(e.target.value); setCurrentPage(1); }} placeholder="Mã NV, họ tên, chức vụ" />
          </div>
          <div className="col-12 col-md-3 d-flex flex-wrap gap-1">
            {byShift.map(([shift, n]) => <span key={shift} className="badge text-bg-light border">{shift}: {n}</span>)}
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <div className="card border-0 shadow-sm rounded-4 overflow-hidden bg-white">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-nowrap" style={{ fontSize: 13 }}>
            <thead className="table-light"><tr><th>Mã NV</th><th>Họ tên</th><th>Chức vụ</th><th>Phòng ban</th><th>Ca</th><th>Ngày vào làm</th></tr></thead>
            <tbody>
              {loading && !data ? (
                <tr><td colSpan={6} className="text-center py-4"><div className="spinner-border spinner-border-sm" role="status" /> Đang tải...</td></tr>
              ) : paginatedItems.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-4 text-muted">Không có nhân viên.</td></tr>
              ) : paginatedItems.map((s) => (
                <tr key={s.id}>
                  <td className="fw-bold text-primary">{s.staffCode}</td><td>{s.fullName}</td><td>{s.position || '-'}</td><td>{s.department || '-'}</td><td>{s.shift || '-'}</td><td>{displayDate(s.hireDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-3 pb-3">
          <Pagination totalItems={filtered.length} itemsPerPage={itemsPerPage} currentPage={currentPage} onPageChange={setCurrentPage} onItemsPerPageChange={setItemsPerPage} pageSizeOptions={[20, 50, 100]} itemName="nhân viên" />
        </div>
      </div>
    </>
  );
};
