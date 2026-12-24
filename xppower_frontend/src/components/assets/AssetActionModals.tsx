import React, { useEffect, useState } from 'react';
import { Modal } from '../common/Modal';
import { AuditChanges } from '../settings/AuditLogPanel';
import { AssetService } from '../../services/AssetService';
import { DepartmentService, type StaffDTO } from '../../services/DepartmentService';
import { errorMessage } from '../../services/api/AxiosClient';
import { ASSET_STATUSES, type AssetDTO, type AuditLogDTO } from '../../dtos/AssetDTO';
import { ACTION_CLASS, ACTION_LABELS } from '../../utils/auditLabels';
import { formatDateTime } from '../../utils/personalDate';
import { toast } from '../../utils/toast';

const listText = (assets: AssetDTO[]) =>
  assets.slice(0, 6).map((a) => a.itAssetCode).join(', ') + (assets.length > 6 ? ` và ${assets.length - 6} tài sản khác` : '');

// ---------------------------------------------------------------- Bàn giao
export const HandoverModal: React.FC<{ assets: AssetDTO[]; onClose: () => void; onDone: (items: AssetDTO[]) => void }> = ({ assets, onClose, onDone }) => {
  const [staffCode, setStaffCode] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [mailUser, setMailUser] = useState('');
  const [department, setDepartment] = useState('');
  const [note, setNote] = useState('');
  const [staff, setStaff] = useState<StaffDTO[]>([]);
  const [saving, setSaving] = useState(false);
  const alreadyUsed = assets.filter((a) => a.assetStatus === 'In Use' && (a.staffCode || a.assignedTo));

  // Gợi ý tên/email/phòng ban theo mã NV (nếu được xem danh sách nhân sự)
  useEffect(() => {
    let alive = true;
    DepartmentService.getStaffList().then((list) => { if (alive) setStaff(list); }).catch(() => { /* không có quyền xem HRM: nhập tay */ });
    return () => { alive = false; };
  }, []);

  const pickStaff = (code: string) => {
    setStaffCode(code);
    const s = staff.find((x) => x.staffCode.toLowerCase() === code.trim().toLowerCase());
    if (s) {
      setAssignedTo(s.fullName);
      if (s.email) setMailUser(s.email);
      if (s.department) setDepartment(s.department);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await AssetService.handover({ ids: assets.map((a) => a.id), staffCode, assignedTo, mailUser, department, note });
      toast.success(res.message);
      onDone(res.items);
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };

  return (
    <Modal title={`🤝 Bàn giao ${assets.length} tài sản`} onClose={onClose} maxWidth={560}>
      <form className="d-flex flex-column gap-2" onSubmit={submit}>
        <div className="small text-muted">{listText(assets)}</div>
        {alreadyUsed.length > 0 && (
          <div className="alert alert-warning py-2 small m-0">
            {alreadyUsed.length} tài sản đang được cấp cho người khác ({alreadyUsed.slice(0, 3).map((a) => `${a.itAssetCode} → ${a.assignedTo || a.staffCode}`).join('; ')}). Bàn giao sẽ chuyển sang người mới.
          </div>
        )}
        <div className="row g-2">
          <div className="col-6">
            <label className="form-label small fw-bold mb-1" htmlFor="ho-code">Mã nhân viên nhận</label>
            <input id="ho-code" className="form-control form-control-sm" list="ho-staff" value={staffCode} onChange={(e) => pickStaff(e.target.value)} placeholder="VD: VN2612246" />
            <datalist id="ho-staff">{staff.slice(0, 500).map((s) => <option key={s.id} value={s.staffCode}>{s.fullName}</option>)}</datalist>
          </div>
          <div className="col-6">
            <label className="form-label small fw-bold mb-1" htmlFor="ho-name">Họ tên người nhận</label>
            <input id="ho-name" className="form-control form-control-sm" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} />
          </div>
          <div className="col-6">
            <label className="form-label small fw-bold mb-1" htmlFor="ho-mail">Email</label>
            <input id="ho-mail" type="email" className="form-control form-control-sm" value={mailUser} onChange={(e) => setMailUser(e.target.value)} />
          </div>
          <div className="col-6">
            <label className="form-label small fw-bold mb-1" htmlFor="ho-dept">Phòng ban</label>
            <input id="ho-dept" className="form-control form-control-sm" value={department} onChange={(e) => setDepartment(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="form-label small fw-bold mb-1" htmlFor="ho-note">Ghi chú bàn giao</label>
          <input id="ho-note" className="form-control form-control-sm" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: kèm sạc, chuột" />
        </div>
        <div className="small text-muted">Sau khi bàn giao, trạng thái chuyển thành <b>In Use</b> và được ghi vào lịch sử.</div>
        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-light border" onClick={onClose}>Huỷ</button>
          <button type="submit" className="btn btn-success fw-bold" disabled={saving || (!staffCode.trim() && !assignedTo.trim())}>{saving ? 'Đang lưu...' : 'Xác nhận bàn giao'}</button>
        </div>
      </form>
    </Modal>
  );
};

// ---------------------------------------------------------------- Thu hồi
export const RecallModal: React.FC<{ assets: AssetDTO[]; onClose: () => void; onDone: (items: AssetDTO[]) => void }> = ({ assets, onClose, onDone }) => {
  const [status, setStatus] = useState('In Stock');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await AssetService.recall(assets.map((a) => a.id), status, note);
      toast.success(res.message);
      onDone(res.items);
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };

  return (
    <Modal title={`🔄 Thu hồi ${assets.length} tài sản`} onClose={onClose} maxWidth={480}>
      <form className="d-flex flex-column gap-2" onSubmit={submit}>
        <ul className="small mb-0 ps-3" style={{ maxHeight: 140, overflowY: 'auto' }}>
          {assets.map((a) => <li key={a.id}><b>{a.itAssetCode}</b> — {a.assignedTo || a.staffCode || <span className="text-muted">chưa cấp cho ai</span>}</li>)}
        </ul>
        <div>
          <label className="form-label small fw-bold mb-1" htmlFor="rc-status">Trạng thái sau khi thu hồi</label>
          <select id="rc-status" className="form-select form-select-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
            {ASSET_STATUSES.filter((s) => s !== 'In Use').map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label small fw-bold mb-1" htmlFor="rc-note">Lý do / tình trạng</label>
          <input id="rc-note" className="form-control form-control-sm" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: nghỉ việc, vỡ màn hình..." />
        </div>
        <div className="small text-muted">Thông tin người dùng (Staff Code, Assigned To, Mail User) sẽ được xoá khỏi tài sản.</div>
        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-light border" onClick={onClose}>Huỷ</button>
          <button type="submit" className="btn btn-danger fw-bold" disabled={saving}>{saving ? 'Đang lưu...' : 'Xác nhận thu hồi'}</button>
        </div>
      </form>
    </Modal>
  );
};

// ---------------------------------------------------------------- Lịch sử
export const AssetHistoryModal: React.FC<{ asset: AssetDTO; onClose: () => void }> = ({ asset, onClose }) => {
  const [items, setItems] = useState<AuditLogDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    AssetService.getHistory(asset.id)
      .then((r) => { if (alive) setItems(r); })
      .catch((err) => { if (alive) { setError(errorMessage(err)); setItems([]); } });
    return () => { alive = false; };
  }, [asset.id]);

  return (
    <Modal title={`📜 Lịch sử · ${asset.itAssetCode}`} onClose={onClose} maxWidth={640}>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {items === null ? <div className="spinner-border spinner-border-sm" role="status" /> : items.length === 0 ? (
        <div className="text-muted small">Chưa có lịch sử (tài sản tạo trước khi nâng cấp chỉ có lịch sử từ thời điểm này trở đi).</div>
      ) : (
        <ol className="list-unstyled m-0 d-flex flex-column gap-2">
          {items.map((h) => (
            <li key={h.id} className="border rounded-3 p-2 small">
              <div className="d-flex justify-content-between gap-2">
                <span><span className={`badge ${ACTION_CLASS[h.action] ?? 'text-bg-secondary'}`}>{ACTION_LABELS[h.action] ?? h.action}</span> <b>{h.actor}</b></span>
                <span className="text-muted">{formatDateTime(h.createdAt)}</span>
              </div>
              <div className="mt-1">{h.summary}</div>
              <AuditChanges log={h} />
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
};
