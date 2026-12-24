import React, { useEffect, useRef } from 'react';

interface ModalProps {
  title: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: number;
  /** Màu nền tiêu đề (vd gradient tím của trang Cài đặt) */
  headerStyle?: React.CSSProperties;
}

/** Modal nhẹ: đóng bằng nút X, phím Esc hoặc bấm nền tối. Khoá cuộn trang phía sau khi mở. */
export const Modal: React.FC<ModalProps> = ({ title, onClose, children, footer, maxWidth, headerStyle }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  return (
    <div className="xp-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="xp-modal shadow"
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        style={maxWidth ? { maxWidth } : undefined}
      >
        <div className="d-flex justify-content-between align-items-center px-3 py-2 border-bottom rounded-top-4" style={headerStyle}>
          <h2 className="fs-6 fw-bold m-0">{title}</h2>
          <button ref={closeRef} type="button" className={`btn-close ${headerStyle ? 'btn-close-white' : ''}`} aria-label="Đóng" onClick={onClose} />
        </div>
        <div className="p-3 xp-modal-body">{children}</div>
        {footer && <div className="px-3 py-2 border-top d-flex justify-content-end gap-2 flex-wrap">{footer}</div>}
      </div>
    </div>
  );
};
