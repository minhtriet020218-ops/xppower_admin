import React, { useMemo, useState } from 'react';
import { ProductionService, type LineDetail } from '../../../services/ProductionService';
import { errorMessage } from '../../../services/api/AxiosClient';
import { useApi } from '../../../hooks/useApi';
import { Modal } from '../../../components/common/Modal';
import { downloadCsv } from '../../../utils/csv';
import { toast } from '../../../utils/toast';
import type { AssetDTO } from '../../../dtos/AssetDTO';

/** Danh sách line sản xuất: số thiết bị theo trạng thái, theo loại, người quản lý (từ bảng tài sản) */
export const ProductionLinesPage: React.FC = () => {
  const { data, loading, error, reload } = useApi(() => ProductionService.getLines(), []);
  const [keyword, setKeyword] = useState('');
  const [onlyBroken, setOnlyBroken] = useState(false);
  const [detail, setDetail] = useState<{ line: LineDetail; items: AssetDTO[] | null } | null>(null);

  const lines = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return (data ?? []).filter((l) => (!onlyBroken || l.broken > 0)
      && (!kw || l.line.toLowerCase().includes(kw) || l.managers.some((m) => m.toLowerCase().includes(kw)) || l.groups.some((g) => g.toLowerCase().includes(kw))));
  }, [data, keyword, onlyBroken]);

  const totals = lines.reduce((t, l) => ({ total: t.total + l.total, active: t.active + l.active, broken: t.broken + l.broken }), { total: 0, active: 0, broken: 0 });

  const openLine = async (line: LineDetail) => {
    setDetail({ line, items: null });
    try { setDetail({ line, items: await ProductionService.getAssets({ line: line.line }) }); } catch (err) { toast.error(errorMessage(err)); setDetail(null); }
  };

  const exportCsv = () => downloadCsv('Production_lines.csv', ['Line', 'Tổng thiết bị', 'Đang dùng', 'Hỏng', 'Khác', 'Nhóm line', 'Người quản lý', 'Theo loại'],
    lines.map((l) => [l.line, l.total, l.active, l.broken, l.other, l.groups.join('; '), l.managers.join('; '), l.categories.map((c) => `${c.category}: ${c.count}`).join('; ')]));

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <div>
          <h2 className="fs-4 fw-bold text-dark m-0">🏭 Production Lines</h2>
          <div className="text-muted small">{lines.length} line · {totals.total} thiết bị · {totals.active} đang dùng · {totals.broken} hỏng</div>
        </div>
        <div className="d-flex gap-2">
          <button className="btn btn-success btn-sm fw-bold" onClick={exportCsv} disabled={lines.length === 0}>📥 CSV</button>
          <button className="btn btn-primary btn-sm fw-bold" onClick={reload} disabled={loading}>🔄 {loading ? 'Đang tải...' : 'Tải lại'}</button>
        </div>
      </div>

      <div className="card border-0 shadow-sm rounded-4 bg-white p-3 mb-3 d-flex flex-row flex-wrap gap-3 align-items-center">
        <input type="search" className="form-control form-control-sm" style={{ maxWidth: 320 }} placeholder="Tìm line, nhóm, người quản lý..." value={keyword} onChange={(e) => setKeyword(e.target.value)} aria-label="Tìm line" />
        <div className="form-check m-0">
          <input id="ln-broken" type="checkbox" className="form-check-input" checked={onlyBroken} onChange={(e) => setOnlyBroken(e.target.checked)} />
          <label className="form-check-label small" htmlFor="ln-broken">Chỉ line có thiết bị hỏng</label>
        </div>
      </div>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <div className="card border-0 shadow-sm rounded-4 overflow-hidden bg-white">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0" style={{ fontSize: 13 }}>
            <thead className="table-light"><tr><th>Line</th><th className="text-center">Tổng</th><th className="text-center">Dùng</th><th className="text-center">Hỏng</th><th className="text-center">Khác</th><th>Theo loại</th><th>Nhóm / Quản lý</th><th /></tr></thead>
            <tbody>
              {loading && !data ? (
                <tr><td colSpan={8} className="text-center py-4"><div className="spinner-border spinner-border-sm" role="status" /> Đang tải...</td></tr>
              ) : lines.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-4 text-muted">Chưa có line nào.</td></tr>
              ) : lines.map((l) => (
                <tr key={l.line}>
                  <td className="fw-bold text-primary text-nowrap">{l.line}</td>
                  <td className="text-center fw-bold">{l.total}</td>
                  <td className="text-center text-success">{l.active}</td>
                  <td className={`text-center ${l.broken ? 'text-danger fw-bold' : ''}`}>{l.broken}</td>
                  <td className="text-center text-secondary">{l.other}</td>
                  <td>{l.categories.slice(0, 4).map((c) => <span key={c.category} className="badge text-bg-light border me-1">{c.category}: {c.count}</span>)}{l.categories.length > 4 && <span className="small text-muted">+{l.categories.length - 4}</span>}</td>
                  <td className="small">{l.groups.join(', ') || '-'}<div className="text-muted">{l.managers.join(', ') || 'Chưa có quản lý'}</div></td>
                  <td className="text-end"><button className="btn btn-outline-primary btn-sm py-0" onClick={() => openLine(l)}>Thiết bị</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {detail && (
        <Modal title={`Thiết bị trên line ${detail.line.line}`} onClose={() => setDetail(null)} maxWidth={900}>
          {!detail.items ? <div className="spinner-border spinner-border-sm" role="status" /> : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0 text-nowrap" style={{ fontSize: 13 }}>
                <thead className="table-light"><tr><th>Mã tài sản</th><th>Hostname</th><th>Loại</th><th>Sản phẩm</th><th>Trạng thái</th><th>Người dùng</th><th>IP</th></tr></thead>
                <tbody>
                  {detail.items.map((a) => (
                    <tr key={a.id}>
                      <td className="fw-bold text-primary">{a.itAssetCode}</td><td>{a.hostname || '-'}</td><td>{a.category || '-'}</td><td>{a.product || '-'}</td>
                      <td><span className={`badge ${a.assetStatus === 'In Use' ? 'bg-success' : a.assetStatus === 'Damaged' ? 'bg-danger' : 'bg-secondary'}`}>{a.assetStatus}</span></td>
                      <td>{a.assignedTo || a.staffCode || '-'}</td><td>{a.ipAddress || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </>
  );
};
