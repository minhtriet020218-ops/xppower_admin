import React, { useState, useMemo, useDeferredValue } from 'react';
import { DepartmentService, type StaffDTO } from '../../../services/DepartmentService';
import { errorMessage } from '../../../services/api/AxiosClient';
import { useApi } from '../../../hooks/useApi';
import { usePagination } from '../../../hooks/usePagination';
import { Pagination } from '../../../components/common/Pagination';
import { Modal } from '../../../components/common/Modal';
import { ImportCsvModal } from '../../../components/common/ImportCsvModal';
import { ReadOnlyNotice } from '../../../components/common/ReadOnlyNotice';
import { DEPARTMENTS, POSITIONS, UNASSIGNED_SHIFT, staffShiftOptions } from '../../../components/personal/constants';
import { displayDate, toDateKey, toInputDate } from '../../../utils/personalDate';
import { downloadCsv, rowsToObjects } from '../../../utils/csv';
import { toast } from '../../../utils/toast';
import type { HrmSubTabType } from '../../DepartmentPage';

interface HrmStaffPageProps {
  onNavigate: (tab: HrmSubTabType) => void;
  canEdit?: boolean;
  pendingShift?: number;
  onOpenShiftRequests?: () => void;
}

const ALL_DEPTS = 'Tất cả phòng ban';
type StaffForm = Omit<StaffDTO, 'id'>;

const emptyForm = (): StaffForm => ({
  staffCode: 'VN' + Math.floor(1000000 + Math.random() * 9000000),
  fullName: '',
  position: 'Staff',
  department: 'PS Production',
  email: '',
  hireDate: toDateKey(new Date()),
  shift: UNASSIGNED_SHIFT,
});

const CSV_HEADERS = ['Mã NV', 'Họ tên', 'Chức vụ', 'Phòng ban', 'Email', 'Ngày vào làm', 'Ca'];
const CSV_COLUMNS: { key: keyof StaffForm; headers: string[] }[] = [
  { key: 'staffCode', headers: ['Mã NV', 'Ma nhan vien', 'Staff Code', 'staffCode'] },
  { key: 'fullName', headers: ['Họ tên', 'Ho va ten', 'Tên nhân viên', 'Full Name', 'fullName'] },
  { key: 'position', headers: ['Chức vụ', 'Position'] },
  { key: 'department', headers: ['Phòng ban', 'Department'] },
  { key: 'email', headers: ['Email'] },
  { key: 'hireDate', headers: ['Ngày vào làm', 'Hire Date', 'hireDate'] },
  { key: 'shift', headers: ['Ca', 'Ca làm việc', 'Shift'] },
];

const includesText = (v: string | null | undefined, kw: string) => (v ?? '').toLowerCase().includes(kw);

export const HrmStaffPage: React.FC<HrmStaffPageProps> = ({ onNavigate, canEdit = false, pendingShift = 0, onOpenShiftRequests }) => {
  const { data, loading, error, reload, mutate } = useApi(() => DepartmentService.getStaffList(), []);
  const employees = useMemo(() => data ?? [], [data]);
  const [keyword, setKeyword] = useState('');
  const [selectedDept, setSelectedDept] = useState(ALL_DEPTS);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showImport, setShowImport] = useState(false);

  // Modal Thêm / Sửa
  const [modal, setModal] = useState<{ mode: 'create' | 'edit'; id?: string } | null>(null);
  const [formData, setFormData] = useState<StaffForm>(emptyForm);
  const [isSaving, setIsSaving] = useState(false);

  const deferredKeyword = useDeferredValue(keyword.trim().toLowerCase());
  const departments = useMemo(
    () => Array.from(new Set([...DEPARTMENTS.slice(0, 5), ...employees.map((e) => e.department).filter(Boolean)])).sort(),
    [employees],
  );

  // Lọc (an toàn với ô trống: trước đây chức vụ/email rỗng làm trang bị lỗi trắng)
  const filteredEmployees = useMemo(() => employees.filter((emp) => {
    const kw = deferredKeyword;
    const matchKeyword = !kw || includesText(emp.staffCode, kw) || includesText(emp.fullName, kw)
      || includesText(emp.position, kw) || includesText(emp.email, kw);
    const matchDept = selectedDept === ALL_DEPTS || emp.department === selectedDept;
    return matchKeyword && matchDept;
  }), [employees, deferredKeyword, selectedDept]);

  const { currentPage, setCurrentPage, itemsPerPage, setItemsPerPage, paginatedItems: paginatedEmployees, totalPages } =
    usePagination(filteredEmployees, 50);

  const visibleIds = new Set(filteredEmployees.map((e) => e.id));
  const selectedVisible = selectedIds.filter((id) => visibleIds.has(id));
  const allPageSelected = paginatedEmployees.length > 0 && paginatedEmployees.every((e) => selectedIds.includes(e.id));

  const handleToggleSelectAll = () => {
    const pageIds = paginatedEmployees.map((e) => e.id);
    setSelectedIds((prev) => (allPageSelected ? prev.filter((id) => !pageIds.includes(id)) : Array.from(new Set([...prev, ...pageIds]))));
  };

  const handleToggleSelectRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const openCreate = () => { setFormData(emptyForm()); setModal({ mode: 'create' }); };
  const openEdit = (emp: StaffDTO) => {
    setFormData({
      staffCode: emp.staffCode,
      fullName: emp.fullName,
      position: emp.position || 'Staff',
      department: emp.department || '',
      email: emp.email || '',
      hireDate: toInputDate(emp.hireDate),
      shift: emp.shift || UNASSIGNED_SHIFT,
    });
    setModal({ mode: 'edit', id: emp.id });
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    if (!formData.fullName.trim() || !formData.staffCode.trim()) {
      toast.error('Vui lòng nhập đầy đủ Mã NV và Họ tên!');
      return;
    }
    setIsSaving(true);
    try {
      if (modal.mode === 'create') {
        const created = await DepartmentService.createStaff(formData);
        mutate((prev) => [created, ...(prev ?? [])]);
        toast.success('Thêm nhân viên thành công!');
      } else if (modal.id) {
        const updated = await DepartmentService.updateStaff(modal.id, formData);
        mutate((prev) => prev?.map((item) => (item.id === modal.id ? updated : item)));
        toast.success('Cập nhật nhân viên thành công!');
      }
      setModal(null);
    } catch (err) {
      toast.error(errorMessage(err, 'Có lỗi xảy ra khi lưu nhân viên!'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSingle = async (id: string, name: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa nhân viên "${name}" không?`)) return;
    try {
      await DepartmentService.deleteStaff(id);
      mutate((prev) => prev?.filter((emp) => emp.id !== id));
      setSelectedIds((prev) => prev.filter((itemId) => itemId !== id));
      toast.success('Đã xóa nhân viên thành công!');
    } catch (err) {
      toast.error(errorMessage(err, 'Không thể xóa nhân viên này!'));
    }
  };

  // Xoá các nhân viên đã tích chọn (1 request thay cho N request song song)
  const handleDeleteSelected = async () => {
    if (selectedVisible.length === 0) {
      toast.warning('Vui lòng tích chọn ít nhất một nhân viên đã nghỉ trong danh sách để xóa!');
      return;
    }
    if (!window.confirm(`Bạn có chắc chắn muốn xóa hàng loạt ${selectedVisible.length} nhân viên đã chọn không?`)) return;
    try {
      const res = await DepartmentService.deleteManyStaff(selectedVisible);
      const removed = new Set(res.deletedIds);
      mutate((prev) => prev?.filter((emp) => !removed.has(emp.id)));
      setSelectedIds([]);
      toast.success(`Đã xóa thành công ${res.deletedIds.length} nhân viên khỏi hệ thống!`);
    } catch (err) {
      toast.error(errorMessage(err, 'Đã có lỗi xảy ra trong quá trình xóa dữ liệu!'));
    }
  };

  // Đổi ca trực tiếp trên bảng: chỉ gửi trường shift
  const handleChangeShift = async (emp: StaffDTO, newShift: string) => {
    try {
      const updated = await DepartmentService.updateStaff(emp.id, { shift: newShift });
      mutate((prev) => prev?.map((item) => (item.id === emp.id ? updated : item)));
      toast.success(`Đã gán ${updated.fullName} vào ${newShift}.`);
    } catch (err) {
      toast.error(errorMessage(err, 'Không thể thay đổi ca cho nhân viên này!'));
    }
  };

  const exportCsv = () => {
    const list = selectedVisible.length ? filteredEmployees.filter((e) => selectedIds.includes(e.id)) : filteredEmployees;
    if (list.length === 0) return toast.warning('Không có nhân viên nào để xuất.');
    downloadCsv(`Danh_sach_nhan_vien_${toDateKey(new Date())}.csv`, CSV_HEADERS,
      list.map((e) => [e.staffCode, e.fullName, e.position, e.department, e.email, e.hireDate, e.shift]));
  };

  return (
    <div className="position-relative">
      {/* HEADER TOOLBAR */}
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <h2 className="fs-3 fw-bold text-dark m-0">Quản Lý Nhân Sự</h2>
        <div className="d-flex flex-wrap gap-2">
          <button className="btn btn-info btn-sm text-white fw-bold px-3 py-2 rounded-2" style={{ backgroundColor: '#38bdf8' }} onClick={() => setShowImport(true)} disabled={!canEdit}>
            📥 Import Nhân viên
          </button>
          <button className="btn btn-light btn-sm fw-bold px-3 py-2 rounded-2 border shadow-sm" onClick={exportCsv}>
            📤 Xuất CSV
          </button>
          <button className="btn btn-warning btn-sm text-white fw-bold px-3 py-2 rounded-2 position-relative" style={{ backgroundColor: '#f59e0b' }} onClick={onOpenShiftRequests}>
            🔄 Yêu Cầu Đổi Ca <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">{pendingShift}</span>
          </button>
        </div>
      </div>

      {!canEdit && <ReadOnlyNotice />}
      {error && <div className="alert alert-danger py-2 small">Lỗi tải danh sách nhân sự: {error} <button className="btn btn-link btn-sm p-0" onClick={reload}>Thử lại</button></div>}

      {/* SEARCH BOX */}
      <div className="card border-0 shadow-sm p-3 p-md-4 mb-4 rounded-4 bg-white">
        <div className="row g-3 align-items-end">
          <div className="col-12 col-lg-6">
            <label className="form-label small fw-bold text-secondary" htmlFor="staff-search">Tìm kiếm nhân viên:</label>
            <input
              id="staff-search"
              type="search"
              className="form-control"
              placeholder="Nhập mã NV, tên, chức vụ, email..."
              value={keyword}
              onChange={(e) => { setKeyword(e.target.value); setCurrentPage(1); }}
            />
          </div>
          <div className="col-12 col-lg-4">
            <label className="form-label small fw-bold text-secondary" htmlFor="staff-dept">Phòng ban:</label>
            <select id="staff-dept" className="form-select" value={selectedDept} onChange={(e) => { setSelectedDept(e.target.value); setCurrentPage(1); }}>
              <option>{ALL_DEPTS}</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="col-12 col-lg-2">
            <button className="btn btn-light w-100 fw-bold border" onClick={() => { setKeyword(''); setSelectedDept(ALL_DEPTS); }}>Làm mới</button>
          </div>
        </div>
      </div>

      {/* THAO TÁC BẢNG */}
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <button className="btn btn-success btn-sm fw-bold px-3 py-2" style={{ backgroundColor: '#16a34a' }} onClick={openCreate} disabled={!canEdit}>
            ➕ Thêm nhân viên
          </button>
          <button className="btn btn-primary btn-sm fw-bold px-3 py-2" style={{ backgroundColor: '#0284c7' }} onClick={reload} disabled={loading}>
            🔄 {loading ? 'Đang tải...' : 'Đồng bộ dữ liệu HRM'}
          </button>
          <button className="btn btn-danger btn-sm fw-bold px-3 py-2" style={{ backgroundColor: '#dc2626' }} onClick={handleDeleteSelected} disabled={!canEdit}>
            🗑️ Xóa NV đã nghỉ ({selectedVisible.length})
          </button>
        </div>
        <button className="btn btn-secondary btn-sm fw-bold px-3 py-2 text-white" style={{ backgroundColor: '#64748b' }} onClick={() => onNavigate('dashboard')}>
          Đóng
        </button>
      </div>

      <div className="text-secondary small fw-bold mb-2">
        Tổng số nhân viên: <span className="text-dark">{filteredEmployees.length}</span> | Hiển thị: <span className="text-dark">{paginatedEmployees.length}</span> nhân viên | Trang: <span className="text-primary">{currentPage}/{totalPages}</span>
      </div>

      {/* TABLE */}
      <div className="card border-0 shadow-sm rounded-4 overflow-hidden bg-white">
        <div className="table-responsive" style={{ maxHeight: '600px' }}>
          <table className="table table-hover table-bordered align-middle mb-0 text-nowrap" style={{ fontSize: '13px' }}>
            <thead className="table-light text-secondary text-uppercase fs-7" style={{ position: 'sticky', top: 0, zIndex: 1 }}>
              <tr>
                <th style={{ width: '40px' }} className="text-center">
                  <input type="checkbox" className="form-check-input" aria-label="Chọn tất cả trên trang" checked={allPageSelected} onChange={handleToggleSelectAll} />
                </th>
                <th>Mã NV</th>
                <th>Tên nhân viên</th>
                <th>Chức vụ</th>
                <th>Phòng ban</th>
                <th>Email</th>
                <th>Ngày vào làm</th>
                <th>Ca</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && employees.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-4"><div className="spinner-border spinner-border-sm text-primary" role="status" /> Đang tải dữ liệu từ PostgreSQL...</td></tr>
              ) : paginatedEmployees.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-4 text-muted">Không tìm thấy nhân viên phù hợp.</td></tr>
              ) : (
                paginatedEmployees.map((emp) => {
                  const isSelected = selectedIds.includes(emp.id);
                  return (
                    <tr key={emp.id} onClick={() => handleToggleSelectRow(emp.id)} className={isSelected ? 'table-active' : ''} style={{ cursor: 'pointer' }}>
                      <td className="text-center" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={isSelected} aria-label={`Chọn ${emp.fullName}`} onChange={() => handleToggleSelectRow(emp.id)} className="form-check-input" />
                      </td>
                      <td className="fw-bold text-primary">{emp.staffCode}</td>
                      <td>{emp.fullName}</td>
                      <td>{emp.position || '-'}</td>
                      <td>{emp.department || '-'}</td>
                      <td>{emp.email || '-'}</td>
                      <td>{displayDate(emp.hireDate)}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <select
                          className="form-select form-select-sm"
                          aria-label={`Ca của ${emp.fullName}`}
                          value={emp.shift || UNASSIGNED_SHIFT}
                          disabled={!canEdit}
                          onChange={(e) => handleChangeShift(emp, e.target.value)}
                        >
                          {staffShiftOptions(emp.shift).map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td>
                        <div className="d-flex gap-1" onClick={(e) => e.stopPropagation()}>
                          <button className="btn btn-primary btn-sm px-2 py-1 fw-bold" style={{ fontSize: '11px' }} onClick={() => openEdit(emp)} disabled={!canEdit}>✏️ Sửa</button>
                          <button className="btn btn-danger btn-sm px-2 py-1 fw-bold" style={{ fontSize: '11px' }} onClick={() => handleDeleteSingle(emp.id, emp.fullName)} disabled={!canEdit}>🗑️ Xóa</button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="px-3 pb-3">
          <Pagination
            totalItems={filteredEmployees.length}
            itemsPerPage={itemsPerPage}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={setItemsPerPage}
            pageSizeOptions={[20, 50, 100, 200]}
            itemName="nhân viên"
          />
        </div>
      </div>

      {/* MODAL THÊM / SỬA NHÂN VIÊN */}
      {modal && (
        <Modal title={modal.mode === 'create' ? '➕ Thêm nhân viên mới' : '✏️ Cập nhật thông tin nhân viên'} onClose={() => setModal(null)} maxWidth={760}>
          <form onSubmit={handleSaveStaff}>
            <div className="row g-3">
              <div className="col-12 col-md-6">
                <label className="form-label small fw-bold text-secondary" htmlFor="sf-code">Mã nhân viên (*)</label>
                <input id="sf-code" type="text" className="form-control form-control-sm" value={formData.staffCode} onChange={(e) => setFormData({ ...formData, staffCode: e.target.value })} required maxLength={50} />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label small fw-bold text-secondary" htmlFor="sf-name">Họ và tên (*)</label>
                <input id="sf-name" type="text" className="form-control form-control-sm" placeholder="Nhập đầy đủ họ tên..." value={formData.fullName} onChange={(e) => setFormData({ ...formData, fullName: e.target.value })} required maxLength={150} />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label small fw-bold text-secondary" htmlFor="sf-pos">Chức vụ</label>
                <select id="sf-pos" className="form-select form-select-sm" value={formData.position} onChange={(e) => setFormData({ ...formData, position: e.target.value })}>
                  {Array.from(new Set([...POSITIONS, formData.position].filter(Boolean))).map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label small fw-bold text-secondary" htmlFor="sf-dept">Phòng ban</label>
                <input id="sf-dept" className="form-control form-control-sm" list="sf-dept-list" value={formData.department} onChange={(e) => setFormData({ ...formData, department: e.target.value })} />
                <datalist id="sf-dept-list">{departments.map((d) => <option key={d} value={d} />)}</datalist>
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label small fw-bold text-secondary" htmlFor="sf-email">Email liên hệ</label>
                <input id="sf-email" type="email" className="form-control form-control-sm" placeholder="example@xppower.com" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label small fw-bold text-secondary" htmlFor="sf-hire">Ngày vào làm</label>
                <input id="sf-hire" type="date" className="form-control form-control-sm" value={formData.hireDate} onChange={(e) => setFormData({ ...formData, hireDate: e.target.value })} />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label small fw-bold text-secondary" htmlFor="sf-shift">Ca làm việc</label>
                <select id="sf-shift" className="form-select form-select-sm" value={formData.shift} onChange={(e) => setFormData({ ...formData, shift: e.target.value })}>
                  {staffShiftOptions(formData.shift).map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div className="d-flex justify-content-end gap-2 border-top pt-3 mt-3">
              <button type="button" className="btn btn-secondary btn-sm px-4 fw-bold rounded-pill" onClick={() => setModal(null)}>Hủy bỏ</button>
              <button type="submit" className="btn btn-primary btn-sm px-4 fw-bold rounded-pill" disabled={isSaving}>{isSaving ? 'Đang lưu...' : 'Lưu dữ liệu'}</button>
            </div>
          </form>
        </Modal>
      )}

      {showImport && (
        <ImportCsvModal<Partial<StaffForm> & { __line: number }, StaffDTO>
          title="📥 Import nhân viên từ CSV"
          templateHeaders={CSV_HEADERS}
          templateName="Mau_import_nhan_vien.csv"
          templateExample={['VN2612999', 'Nguyễn Văn A', 'Staff', 'PS Production', 'a.nguyen@xppower.com', '2025-03-05', 'Ca 1']}
          toRows={(table) => rowsToObjects(table, CSV_COLUMNS)}
          describe={(r) => `${r.staffCode || '(thiếu mã)'} — ${r.fullName || '(thiếu tên)'}${r.department ? ` · ${r.department}` : ''}`}
          onImport={(rows, mode) => DepartmentService.importStaff(rows, mode)}
          onDone={(r) => { if (r.created || r.updated) reload(); }}
          onClose={() => setShowImport(false)}
        />
      )}
    </div>
  );
};
