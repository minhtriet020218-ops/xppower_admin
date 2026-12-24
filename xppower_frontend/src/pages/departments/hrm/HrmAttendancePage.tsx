import React, { useMemo, useState } from 'react';
import { HrmService, type AttendanceRow, type DayStatus, type PunchLog } from '../../../services/HrmService';
import { errorMessage } from '../../../services/api/AxiosClient';
import { useApi } from '../../../hooks/useApi';
import { usePagination } from '../../../hooks/usePagination';
import { Pagination } from '../../../components/common/Pagination';
import { Modal } from '../../../components/common/Modal';
import { ReadOnlyNotice } from '../../../components/common/ReadOnlyNotice';
import { addDays, formatDateVN, formatDayLabel, pad, toDateKey } from '../../../utils/personalDate';
import { downloadCsv } from '../../../utils/csv';
import { toast } from '../../../utils/toast';

const STATUS_CLASS: Record<DayStatus, string> = {
  'Đủ công': 'text-bg-success',
  'Đang làm': 'text-bg-info',
  'Thiếu giờ ra': 'text-bg-warning',
  'Thiếu giờ vào': 'text-bg-warning',
  'Nghỉ phép': 'text-bg-primary',
  'Cuối tuần': 'text-bg-light border',
  'Chưa chấm công': 'text-bg-danger',
  'Chưa đến ngày': 'text-bg-light border',
};

const ALL = 'Tất cả';

export const HrmAttendancePage: React.FC<{ canEdit?: boolean }> = ({ canEdit = false }) => {
  const today = toDateKey(new Date());
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState<string>(ALL);
  const [dept, setDept] = useState<string>(ALL);
  const [keyword, setKeyword] = useState('');
  const { data, loading, error, reload } = useApi(() => HrmService.getAttendance(date), [date]);
  const rows = useMemo(() => data?.items ?? [], [data]);

  const [detail, setDetail] = useState<AttendanceRow | null>(null);
  const [logs, setLogs] = useState<PunchLog[] | null>(null);
  const [manual, setManual] = useState<{ username: string; fullName: string } | null>(null);
  const [manualTime, setManualTime] = useState('08:00');
  const [manualNote, setManualNote] = useState('');
  const [saving, setSaving] = useState(false);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r) => m.set(r.status, (m.get(r.status) ?? 0) + 1));
    return m;
  }, [rows]);
  const departments = useMemo(() => Array.from(new Set(rows.map((r) => r.department))).sort(), [rows]);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return rows.filter((r) => (status === ALL || r.status === status || (status === 'Đi muộn' && r.late))
      && (dept === ALL || r.department === dept)
      && (!kw || r.username.toLowerCase().includes(kw) || (r.fullName || '').toLowerCase().includes(kw)));
  }, [rows, status, dept, keyword]);
  const lateCount = rows.filter((r) => r.late).length;

  const { currentPage, setCurrentPage, itemsPerPage, setItemsPerPage, paginatedItems } = usePagination(filtered, 50);

  const openDetail = async (r: AttendanceRow) => {
    setDetail(r); setLogs(null);
    try { setLogs(await HrmService.getPunchLogs(r.username, date)); } catch (err) { toast.error(errorMessage(err)); setLogs([]); }
  };

  const removeLog = async (id: string) => {
    if (!detail || !window.confirm('Xoá giờ chấm công bổ sung này?')) return;
    try {
      await HrmService.removeManualPunch(id);
      toast.success('Đã xoá giờ chấm công bổ sung.');
      setLogs(await HrmService.getPunchLogs(detail.username, date));
      reload();
    } catch (err) { toast.error(errorMessage(err)); }
  };

  const openManual = (r: AttendanceRow) => {
    setManual({ username: r.username, fullName: r.fullName });
    const now = new Date();
    setManualTime(date === today ? `${pad(now.getHours())}:${pad(now.getMinutes())}` : r.checkIn ? '17:00' : '08:00');
    setManualNote('');
  };

  const saveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manual) return;
    setSaving(true);
    try {
      const res = await HrmService.addManualPunch({ username: manual.username, date, time: manualTime, note: manualNote });
      toast.success(res.message);
      setManual(null);
      reload();
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };

  const exportCsv = () => downloadCsv(`Cham_cong_${date}.csv`,
    ['Ngày', 'Mã NV', 'Họ tên', 'Phòng ban', 'Ca', 'Giờ vào', 'Giờ ra', 'Số lần quẹt', 'Trạng thái', 'Đi muộn', 'Nghỉ phép', 'Có chấm bổ sung'],
    filtered.map((r) => [date, r.username, r.fullName, r.department, r.shift, r.checkIn ?? '', r.checkOut ?? '', r.punches, r.status, r.late ? 'Có' : '', r.leave ?? '', r.manual ? 'Có' : '']));

  const chip = (label: string, n: number | undefined, cls = 'btn-outline-secondary') => (
    <button key={label} type="button" className={`btn btn-sm rounded-pill fw-semibold ${status === label ? 'btn-dark' : cls}`} onClick={() => { setStatus(status === label ? ALL : label); setCurrentPage(1); }}>
      {label} <span className="badge text-bg-light ms-1">{n ?? 0}</span>
    </button>
  );

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <h2 className="fs-3 fw-bold text-dark m-0">⏰ Quản Lý Chấm Công</h2>
        <div className="d-flex align-items-center gap-2">
          <button className="btn btn-light border btn-sm" onClick={() => setDate(addDays(date, -1))} aria-label="Ngày trước">←</button>
          <input type="date" className="form-control form-control-sm" style={{ width: 160 }} value={date} max={addDays(today, 30)} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Chọn ngày" />
          <button className="btn btn-light border btn-sm" onClick={() => setDate(addDays(date, 1))} aria-label="Ngày sau">→</button>
          <button className="btn btn-outline-primary btn-sm fw-bold" onClick={() => setDate(today)} disabled={date === today}>Hôm nay</button>
        </div>
      </div>
      <div className="text-muted small mb-3">{formatDayLabel(date)}/{date.slice(0, 4)} · Giờ vào = lần quẹt đầu, giờ ra = lần quẹt cuối trong ngày. Nguồn: vân tay trên Trang cá nhân + chấm bổ sung của HRM.</div>

      {!canEdit && <ReadOnlyNotice />}
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <div className="d-flex flex-wrap gap-2 mb-3">
        {chip(ALL, rows.length, 'btn-outline-dark')}
        {chip('Đủ công', counts.get('Đủ công'), 'btn-outline-success')}
        {chip('Đang làm', counts.get('Đang làm'), 'btn-outline-info')}
        {chip('Thiếu giờ ra', counts.get('Thiếu giờ ra'), 'btn-outline-warning')}
        {chip('Thiếu giờ vào', counts.get('Thiếu giờ vào'), 'btn-outline-warning')}
        {chip('Chưa chấm công', counts.get('Chưa chấm công'), 'btn-outline-danger')}
        {chip('Nghỉ phép', counts.get('Nghỉ phép'), 'btn-outline-primary')}
        {chip('Đi muộn', lateCount, 'btn-outline-danger')}
      </div>

      <div className="card border-0 shadow-sm rounded-4 bg-white p-3 mb-3">
        <div className="row g-2 align-items-end">
          <div className="col-12 col-md-5">
            <label className="form-label small fw-bold text-secondary" htmlFor="att-q">Tìm nhân viên</label>
            <input id="att-q" type="search" className="form-control form-control-sm" placeholder="Mã NV hoặc họ tên" value={keyword} onChange={(e) => { setKeyword(e.target.value); setCurrentPage(1); }} />
          </div>
          <div className="col-12 col-md-4">
            <label className="form-label small fw-bold text-secondary" htmlFor="att-dept">Phòng ban</label>
            <select id="att-dept" className="form-select form-select-sm" value={dept} onChange={(e) => { setDept(e.target.value); setCurrentPage(1); }}>
              <option>{ALL}</option>
              {departments.map((d) => <option key={d}>{d}</option>)}
            </select>
          </div>
          <div className="col-12 col-md-3 d-flex gap-2">
            <button className="btn btn-primary btn-sm fw-bold flex-fill" onClick={reload} disabled={loading}>🔄 {loading ? 'Đang tải' : 'Tải lại'}</button>
            <button className="btn btn-success btn-sm fw-bold flex-fill" onClick={exportCsv} disabled={filtered.length === 0}>📥 CSV</button>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm rounded-4 overflow-hidden bg-white">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0 text-nowrap" style={{ fontSize: 13 }}>
            <thead className="table-light">
              <tr>
                <th>Mã NV</th><th>Họ tên</th><th>Phòng ban</th><th>Ca</th><th>Giờ vào</th><th>Giờ ra</th><th>Trạng thái</th><th className="text-end">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-4"><div className="spinner-border spinner-border-sm text-primary" role="status" /> Đang tải...</td></tr>
              ) : paginatedItems.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-4 text-muted">Không có dữ liệu phù hợp.</td></tr>
              ) : paginatedItems.map((r) => (
                <tr key={r.username}>
                  <td className="fw-bold text-primary">{r.username}</td>
                  <td>{r.fullName}</td>
                  <td>{r.department}</td>
                  <td>{r.shift}</td>
                  <td>{r.checkIn ?? '-'} {r.late && <span className="badge text-bg-danger ms-1" title="Vào muộn hơn giờ bắt đầu ca quá 5 phút">Muộn</span>}</td>
                  <td>{r.checkOut ?? '-'}</td>
                  <td>
                    <span className={`badge rounded-pill ${STATUS_CLASS[r.status] ?? 'text-bg-secondary'}`}>{r.status}</span>
                    {r.leave && <span className="small text-muted ms-1">{r.leave}</span>}
                    {r.manual && <span className="badge text-bg-light border ms-1" title="Có giờ chấm công bổ sung">✍️ bổ sung</span>}
                  </td>
                  <td className="text-end">
                    <div className="d-inline-flex gap-1">
                      <button className="btn btn-outline-secondary btn-sm py-0" onClick={() => openDetail(r)} disabled={r.punches === 0}>Chi tiết</button>
                      {canEdit && <button className="btn btn-outline-primary btn-sm py-0" onClick={() => openManual(r)} disabled={date > today}>+ Chấm bổ sung</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-3 pb-3">
          <Pagination totalItems={filtered.length} itemsPerPage={itemsPerPage} currentPage={currentPage} onPageChange={setCurrentPage} onItemsPerPageChange={setItemsPerPage} pageSizeOptions={[20, 50, 100, 200]} itemName="nhân viên" />
        </div>
      </div>

      {detail && (
        <Modal title={`Chi tiết chấm công · ${detail.fullName} · ${formatDateVN(date)}`} onClose={() => setDetail(null)} maxWidth={560}>
          {logs === null ? <div className="spinner-border spinner-border-sm" role="status" /> : (
            <ul className="list-group">
              {logs.map((l) => (
                <li key={l.id} className="list-group-item d-flex justify-content-between align-items-center gap-2">
                  <div>
                    <b>{l.time}</b> · {l.method === 'passkey' ? '🔐 Vân tay' : '✍️ Bổ sung'}
                    {l.note && <div className="small text-muted">{l.note}{l.createdBy ? ` — ${l.createdBy}` : ''}</div>}
                  </div>
                  {l.method === 'manual' && canEdit && <button className="btn btn-outline-danger btn-sm" onClick={() => removeLog(l.id)}>Xoá</button>}
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {manual && (
        <Modal title={`Chấm công bổ sung · ${manual.fullName}`} onClose={() => setManual(null)} maxWidth={420}>
          <form className="d-flex flex-column gap-2" onSubmit={saveManual}>
            <div className="small text-muted">Ngày {formatDateVN(date)} — dùng khi nhân viên quên chấm hoặc thiết bị lỗi. Thao tác được ghi vào nhật ký hệ thống.</div>
            <div>
              <label className="form-label small fw-bold mb-1" htmlFor="mp-time">Giờ</label>
              <input id="mp-time" type="time" className="form-control" value={manualTime} onChange={(e) => setManualTime(e.target.value)} required />
            </div>
            <div>
              <label className="form-label small fw-bold mb-1" htmlFor="mp-note">Lý do (bắt buộc)</label>
              <input id="mp-note" className="form-control" maxLength={200} value={manualNote} onChange={(e) => setManualNote(e.target.value)} placeholder="VD: Quên chấm ra, đã xác nhận với Leader" required />
            </div>
            <div className="d-flex justify-content-end gap-2 mt-2">
              <button type="button" className="btn btn-light border" onClick={() => setManual(null)}>Huỷ</button>
              <button type="submit" className="btn btn-primary fw-bold" disabled={saving || !manualNote.trim()}>{saving ? 'Đang lưu...' : 'Lưu'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
};
