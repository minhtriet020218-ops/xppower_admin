import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Modal } from '../common/Modal';
import type { AssetDTO } from '../../dtos/AssetDTO';

/**
 * "In mã tài sản": xem trước và in tem QR cho các tài sản đã chọn.
 * QR chứa mã tài sản (IT ASSET-CODE) — quét bằng điện thoại / máy quét để tra cứu nhanh.
 */
export const AssetLabelsModal: React.FC<{ assets: AssetDTO[]; onClose: () => void }> = ({ assets, onClose }) => {
  const [size, setSize] = useState<'small' | 'large'>('large');
  const qr = size === 'large' ? 96 : 64;

  return (
    <Modal title={`🖨️ In mã tài sản (${assets.length} tem)`} onClose={onClose} maxWidth={900}
      footer={(
        <>
          <select className="form-select form-select-sm w-auto me-auto" value={size} onChange={(e) => setSize(e.target.value as 'small' | 'large')} aria-label="Cỡ tem">
            <option value="large">Tem lớn (3 cột)</option>
            <option value="small">Tem nhỏ (4 cột)</option>
          </select>
          <button type="button" className="btn btn-light border" onClick={onClose}>Đóng</button>
          <button type="button" className="btn btn-primary fw-bold" onClick={() => window.print()}>🖨️ In / Lưu PDF</button>
        </>
      )}>
      <div className={`xp-print-area xp-labels xp-labels-${size}`}>
        {assets.map((a) => (
          <div key={a.id} className="xp-label">
            <QRCodeSVG value={a.itAssetCode} size={qr} level="M" />
            <div className="xp-label-text">
              <div className="fw-bold">{a.itAssetCode}</div>
              {a.hostname && <div>{a.hostname}</div>}
              <div className="text-muted">{[a.category, a.product].filter(Boolean).join(' · ')}</div>
              {a.serialNumber && <div className="text-muted">S/N: {a.serialNumber}</div>}
              <div className="text-muted" style={{ fontSize: 9 }}>XP POWER · IT ASSET</div>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
};
