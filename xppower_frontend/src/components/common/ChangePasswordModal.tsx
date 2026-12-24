import React, { useState } from 'react';
import { Modal } from './Modal';
import { AuthService } from '../../services/AuthService';
import { errorMessage } from '../../services/api/AxiosClient';
import { toast } from '../../utils/toast';

const MIN_LENGTH = 6;

/** Đổi mật khẩu của chính mình. Đổi xong các thiết bị khác bị đăng xuất. */
export const ChangePasswordModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (next.length < MIN_LENGTH) return setError(`Mật khẩu mới tối thiểu ${MIN_LENGTH} ký tự.`);
    if (next !== confirm) return setError('Nhập lại mật khẩu mới không khớp.');
    if (next === current) return setError('Mật khẩu mới phải khác mật khẩu hiện tại.');
    setSaving(true);
    try {
      toast.success(await AuthService.changePassword(current, next));
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="🔑 Đổi mật khẩu" onClose={onClose} maxWidth={420}>
      <form onSubmit={submit} className="d-flex flex-column gap-2" noValidate>
        {error && <div className="alert alert-danger py-2 small m-0" role="alert">{error}</div>}
        <div>
          <label className="form-label small fw-bold mb-1" htmlFor="cp-current">Mật khẩu hiện tại</label>
          <input id="cp-current" type="password" className="form-control" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </div>
        <div>
          <label className="form-label small fw-bold mb-1" htmlFor="cp-new">Mật khẩu mới</label>
          <input id="cp-new" type="password" className="form-control" autoComplete="new-password" placeholder={`Tối thiểu ${MIN_LENGTH} ký tự`} value={next} onChange={(e) => setNext(e.target.value)} required />
        </div>
        <div>
          <label className="form-label small fw-bold mb-1" htmlFor="cp-confirm">Nhập lại mật khẩu mới</label>
          <input id="cp-confirm" type="password" className="form-control" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </div>
        <div className="d-flex justify-content-end gap-2 mt-2">
          <button type="button" className="btn btn-light border" onClick={onClose}>Huỷ</button>
          <button type="submit" className="btn btn-primary fw-bold" disabled={saving || !current || !next}>
            {saving ? 'Đang lưu...' : 'Đổi mật khẩu'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
