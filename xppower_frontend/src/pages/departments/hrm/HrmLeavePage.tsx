import React, { useMemo, useState } from 'react';
import { HrmService, type HrmLeaveRequest, type HrmShiftChange } from '../../../services/HrmService';
import { errorMessage } from '../../../services/api/AxiosClient';
import { useApi } from '../../../hooks/useApi';
import { Modal } from '../../../components/common/Modal';
import { ReadOnlyNotice } from '../../../components/common/ReadOnlyNotice';
import { StatusBadge } from '../../../components/personal/StatusBadge';
import { formatDateTime, formatDateVN, eachDayBetween } from '../../../utils/personalDate';
import { downloadCsv } from '../../../utils/csv';
import { toast } from '../../../utils/toast';
import type { RequestStatus } from '../../../dtos/PersonalDTO';

export type LeaveView = 'leave' | 'shift';

interface HrmLeavePageProps {
  canEdit?: boolean;
  view: LeaveView;
  onViewChange: (v: LeaveView) => void;
  /** Báo số đơn chờ duyệt mới cho badge */
  onChanged?: (counts: { leave: number; shift: number }) => void;
}

const STATUS_FILTERS: (RequestStatus | '')[] = ['Chờ duyệt', 'Đã duyệt', 'Từ chối', ''];
type Target = { kind: LeaveView; id: string; name: string; approve: boolean };

export const HrmLeavePage: React.FC<HrmLeavePageProps> = ({ canEdit = false, view, onViewChange, onChanged }) => {
  const [status, setStatus] = useState<RequestStatus | ''>('Chờ duyệt');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const leave = useApi(() => (view === 'leave' ? HrmService.getLeaveRequests({ status, q: query }) : Promise.resolve([] as HrmLeaveRequest[])), [view, status, query]);
  const shift = useApi(() => (view === 'shift' ? HrmService.getShiftChanges({ status, q: query }) : Promise.resolve([] as HrmShiftChange[])), [view, status, query]);
  const counts = useApi(() => HrmService.getPendingCounts(), [view]);

  const [target, setTarget] = useState<Target | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const list = view === 'leave' ? leave : shift;
  const leaveRows = useMemo(() => leave.data ?? [], [leave.data]);
  const shiftRows = useMemo(() => shift.data ?? [], [shift.data]);

  const openReview = (t: Target) => { setTarget(t); setNote(''); };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setSaving(true);
    try {
      const statusValue = target.approve ? 'Đã duyệt' : 'Từ chối';
      const res = target.kind === 'leave'
        ? await HrmService.reviewLeave(target.id, statusValue, note)
        : await HrmService.reviewShift(target.id, statusValue, note);
      toast.success(res.message);
      setTarget(null);
      list.reload();
      const c = await HrmService.getPendingCounts();
      counts.mutate(() => c);
      onChanged?.(c);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    if (view === 'leave') {
      downloadCsv('Don_nghi_phep.csv', ['Mã NV', 'Họ tên', 'Phòng ban', 'Loại phép', 'Thời gian', 'Từ ngày', 'Đến ngày', 'Số ngày', 'Lý do', 'Email quản lý', 'Trạng thái', 'Người duyệt', 'Ghi chú duyệt', 'Ngày gửi'],
        leaveRows.map((r) => [r.username, r.fullName, r.department, r.leaveType, r.duration, r.fromDate, r.toDate,
          r.duration === 'Cả ngày' ? eachDayBetween(r.fromDate, r.toDate, 366).length : 0.5,
          r.reason ?? '', r.managerEmail, r.status, r.reviewedBy ?? '', r.reviewNote ?? '', formatDateTime(r.createdAt)]));
    } else {
      downloadCsv('Yeu_cau_doi_ca.csv', ['Mã NV', 'Họ tên', 'Phòng ban', 'Ca hiện tại', 'Ca muốn đổi', 'Lý do', 'Trạng thái', 'Người duyệt', 'Ghi chú duyệt', 'Ngày gửi'],
        shiftRows.map((r) => [r.username, r.fullName, r.department, r.currentShift, r.desiredShift, r.reason, r.status, r.reviewedBy ?? '', r.reviewNote ?? '', formatDateTime(r.createdAt)]));
    }
  };

  const reviewButtons = (kind: LeaveView, id: string, name: string, st: RequestStatus) => (
    canEdit && st === 'Chờ duyệt' ? (
      <div className="d-inline-flex gap-1">
        <button className="btn btn-success btn-sm py-0 fw-bold" onClick={() => openReview({ kind, id, name, approve: true })}>✔ Duyệt</button>
        <button className="btn btn-outline-danger btn-sm py-0 fw-bold" onClick={() => openReview({ kind, id, name, approve: false })}>✖ Từ chối</button>
      </div>
    ) : null
  );

  const reviewInfo = (r: { reviewedBy?: string; reviewedAt?: string; reviewNote?: string }) => (
    r.reviewedBy ? <div className="small text-muted">{r.reviewedBy} · {formatDateTime(r.reviewedAt)}{r.reviewNote ? ` — ${r.reviewNote}` : ''}</div> : null
  );

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <h2 className="fs-3 fw-bold text-dark m-0">📅 Nghỉ Phép & Đổi Ca</h2>
        <div className="btn-group" role="tablist">
          <button role="tab" aria-selected={view === 'leave'} className={`btn btn-sm fw-bold ${view === 'leave' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => onViewChange('leave')}>
            Đơn nghỉ phép <span className="badge text-bg-danger ms-1">{counts.data?.leave ?? 0}</span>
          </button>
          <button role="tab" aria-selected={view === 'shift'} className={`btn btn-sm fw-bold ${view === 'shift' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => onViewChange('shift')}>
            Yêu cầu đổi ca <span className="badge text-bg-danger ms-1">{counts.data?.shift ?? 0}</span>
          </button>
        </div>
      </div>

      {!canEdit && <ReadOnlyNotice />}

      <div className="card border-0 shadow-sm rounded-4 bg-white p-3 mb-3">
        <form className="row g-2 align-items-end" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
          <div className="col-12 col-md-5">
            <label className="form-label small fw-bold text-secondary" htmlFor="lv-q">Tìm theo mã NV, họ tên, phòng ban</label>
            <input id="lv-q" type="search" className="form-control form-control-sm" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="col-12 col-md-4">
            <label className="form-label small fw-bold text-secondary" htmlFor="lv-st">Trạng thái</label>
            <select id="lv-st" className="form-select form-select-sm" value={status} onChange={(e) => setStatus(e.target.value as RequestStatus | '')}>
              {STATUS_FILTERS.map((s) => <option key={s} value={s}>{s || 'Tất cả'}</option>)}
            </select>
          </div>
          <div className="col-12 col-md-3 d-flex gap-2">
            <button type="submit" className="btn btn-primary btn-sm fw-bold flex-fill">🔍 Tìm</button>
            <button type="button" className="btn btn-success btn-sm fw-bold flex-fill" onClick={exportCsv}>📥 CSV</button>
          </div>
        </form>
      </div>

      {list.error && <div className="alert alert-danger py-2 small">{list.error}</div>}

      <div className="card border-0 shadow-sm rounded-4 overflow-hidden bg-white">
        <div className="table-responsive">
          {view === 'leave' ? (
            <table className="table table-hover align-middle mb-0" style={{ fontSize: 13 }}>
              <thead className="table-light"><tr><th>Nhân viên</th><th>Loại phép</th><th>Thời gian nghỉ</th><th>Lý do</th><th>Gửi lúc</th><th>Trạng thái</th><th className="text-end">Thao tác</th></tr></thead>
              <tbody>
                {leave.loading && leaveRows.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-4"><div className="spinner-border spinner-border-sm" role="status" /> Đang tải...</td></tr>
                ) : leaveRows.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-4 text-muted">Không có đơn nào.</td></tr>
                ) : leaveRows.map((r) => (
                  <tr key={r.id}>
                    <td><b>{r.fullName}</b><div className="small text-muted">{r.username} · {r.department}</div></td>
                    <td>{r.leaveType}<div className="small text-muted">{r.duration}</div></td>
                    <td className="text-nowrap">{formatDateVN(r.fromDate)}{r.toDate !== r.fromDate && <> – {formatDateVN(r.toDate)}</>}</td>
                    <td style={{ maxWidth: 260 }}>{r.reason || '-'}<div className="small text-muted">QL: {r.managerEmail}</div></td>
                    <td className="text-nowrap small">{formatDateTime(r.createdAt)}</td>
                    <td><StatusBadge status={r.status} />{reviewInfo(r)}</td>
                    <td className="text-end text-nowrap">{reviewButtons('leave', r.id, r.fullName, r.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="table table-hover align-middle mb-0" style={{ fontSize: 13 }}>
              <thead className="table-light"><tr><th>Nhân viên</th><th>Đổi ca</th><th>Lý do</th><th>Gửi lúc</th><th>Trạng thái</th><th className="text-end">Thao tác</th></tr></thead>
              <tbody>
                {shift.loading && shiftRows.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-4"><div className="spinner-border spinner-border-sm" role="status" /> Đang tải...</td></tr>
                ) : shiftRows.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-4 text-muted">Không có yêu cầu nào.</td></tr>
                ) : shiftRows.map((r) => (
                  <tr key={r.id}>
                    <td><b>{r.fullName}</b><div className="small text-muted">{r.username} · {r.department}</div></td>
                    <td className="text-nowrap"><b>{r.currentShift}</b> → <b className="text-primary">{r.desiredShift}</b>{r.staffShift && r.status === 'Chờ duyệt' && r.staffShift !== r.currentShift && <div className="small text-warning-emphasis">Ca hiện tại trong HRM: {r.staffShift}</div>}</td>
                    <td style={{ maxWidth: 280 }}>{r.reason}</td>
                    <td className="text-nowrap small">{formatDateTime(r.createdAt)}</td>
                    <td><StatusBadge status={r.status} />{reviewInfo(r)}</td>
                    <td className="text-end text-nowrap">{reviewButtons('shift', r.id, r.fullName, r.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {target && (
        <Modal title={`${target.approve ? '✔ Duyệt' : '✖ Từ chối'} ${target.kind === 'leave' ? 'đơn nghỉ phép' : 'yêu cầu đổi ca'} · ${target.name}`} onClose={() => setTarget(null)} maxWidth={440}>
          <form className="d-flex flex-column gap-2" onSubmit={submitReview}>
            {target.approve && target.kind === 'shift' && <div className="alert alert-info py-2 small m-0">Duyệt xong, ca làm của nhân viên trong HRM sẽ được cập nhật theo ca mới.</div>}
            <label className="form-label small fw-bold mb-0" htmlFor="rv-note">{target.approve ? 'Ghi chú (tuỳ chọn)' : 'Lý do từ chối (bắt buộc)'}</label>
            <textarea id="rv-note" className="form-control" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-light border" onClick={() => setTarget(null)}>Huỷ</button>
              <button type="submit" className={`btn fw-bold ${target.approve ? 'btn-success' : 'btn-danger'}`} disabled={saving || (!target.approve && !note.trim())}>
                {saving ? 'Đang lưu...' : target.approve ? 'Xác nhận duyệt' : 'Xác nhận từ chối'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
};
