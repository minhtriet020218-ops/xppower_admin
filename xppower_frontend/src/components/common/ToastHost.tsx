import React, { useSyncExternalStore } from 'react';
import { toastStore } from '../../utils/toast';

/** Vùng hiển thị thông báo nổi góc trên bên phải (đặt 1 lần trong App) */
export const ToastHost: React.FC = () => {
  const items = useSyncExternalStore(toastStore.subscribe, toastStore.getSnapshot);
  if (items.length === 0) return null;
  return (
    <div className="xp-toasts" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`alert alert-${t.type} shadow d-flex justify-content-between align-items-start gap-2 mb-2`} role={t.type === 'danger' ? 'alert' : 'status'}>
          <span style={{ whiteSpace: 'pre-line' }}>{t.text}</span>
          <button type="button" className="btn-close" aria-label="Đóng thông báo" onClick={() => toastStore.dismiss(t.id)} />
        </div>
      ))}
    </div>
  );
};
