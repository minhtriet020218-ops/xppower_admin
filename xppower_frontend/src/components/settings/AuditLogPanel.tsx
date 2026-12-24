import React, { useState } from 'react';
import { UserService } from '../../services/UserService';
import { useApi } from '../../hooks/useApi';
import { formatDateTime } from '../../utils/personalDate';
import { downloadCsv } from '../../utils/csv';
import type { AuditLogDTO } from '../../dtos/AssetDTO';
import { ACTION_CLASS, ACTION_LABELS, ENTITY_LABELS } from '../../utils/auditLabels';

const PAGE = 50;

/** Hiển thị chi tiết thay đổi { field: [cũ, mới] } nếu có */
export const AuditChanges: React.FC<{ log: AuditLogDTO }> = ({ log }) => {
  const changes = (log.details as { changes?: Record<string, [unknown, unknown]> } | null)?.changes;
  const note = (log.details as { note?: string } | null)?.note;
  if (!changes && !note) return null;
  return (
    <div className="small text-muted mt-1">
      {changes && Object.entries(changes).map(([k, [a, b]]) => (
        <div key={k}><code>{k}</code>: <s>{String(a ?? '∅')}</s> → <b className="text-dark">{String(b ?? '∅')}</b></div>
      ))}
      {note && <div>Ghi chú: {note}</div>}
    </div>
  );
};

/** Cài đặt › Lịch sử hệ thống: nhật ký mọi thao tác (ai, làm gì, lúc nào) */
export const AuditLogPanel: React.FC = () => {
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const { data, loading, error, reload } = useApi(
    () => UserService.getAuditLogs({ entity, action, q: query, limit: PAGE, offset }), [entity, action, query, offset]);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  const exportCsv = async () => {
    const all = await UserService.getAuditLogs({ entity, action, q: query, limit: 500, offset: 0 });
    downloadCsv('Nhat_ky_he_thong.csv', ['Thời gian', 'Người thực hiện', 'Hành động', 'Đối tượng', 'Mã', 'Nội dung', 'IP'],
      all.items.map((l) => [formatDateTime(l.createdAt), l.actor, ACTION_LABELS[l.action] ?? l.action, ENTITY_LABELS[l.entity] ?? l.entity, l.entityId ?? '', l.summary ?? '', l.ip ?? '']));
  };

  return (
    <div className="card border-0 shadow-sm p-4 rounded-4 bg-white">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h4 className="fw-bold text-dark m-0">📜 Lịch sử hoạt động hệ thống</h4>
        <div className="d-flex gap-2">
          <button className="btn btn-outline-success btn-sm fw-bold" onClick={exportCsv} disabled={total === 0}>📥 CSV (500 dòng mới nhất)</button>
          <button className="btn btn-outline-primary btn-sm fw-bold" onClick={reload} disabled={loading}>🔄</button>
        </div>
      </div>

      <form className="row g-2 mb-3" onSubmit={(e) => { e.preventDefault(); setOffset(0); setQuery(q.trim()); }}>
        <div className="col-12 col-md-3">
          <select className="form-select form-select-sm" value={entity} onChange={(e) => { setEntity(e.target.value); setOffset(0); }} aria-label="Đối tượng">
            <option value="">Mọi đối tượng</option>
            {Object.entries(ENTITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="col-12 col-md-3">
          <select className="form-select form-select-sm" value={action} onChange={(e) => { setAction(e.target.value); setOffset(0); }} aria-label="Hành động">
            <option value="">Mọi hành động</option>
            {Object.entries(ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="col-12 col-md-4">
          <input type="search" className="form-control form-control-sm" placeholder="Tìm theo nội dung, người thực hiện, mã..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="col-12 col-md-2"><button className="btn btn-primary btn-sm w-100 fw-bold">🔍 Tìm</button></div>
      </form>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <div className="table-responsive">
        <table className="table table-hover align-middle mb-0" style={{ fontSize: 13 }}>
          <thead className="table-light"><tr><th className="text-nowrap">Thời gian</th><th>Người thực hiện</th><th>Hành động</th><th>Nội dung</th><th>IP</th></tr></thead>
          <tbody>
            {loading && items.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-4"><div className="spinner-border spinner-border-sm" role="status" /></td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-4 text-muted">Chưa có nhật ký nào.</td></tr>
            ) : items.map((l) => (
              <tr key={l.id}>
                <td className="text-nowrap small">{formatDateTime(l.createdAt)}</td>
                <td className="fw-semibold">{l.actor}</td>
                <td className="text-nowrap">
                  <span className={`badge ${ACTION_CLASS[l.action] ?? 'text-bg-secondary'}`}>{ACTION_LABELS[l.action] ?? l.action}</span>
                  <div className="small text-muted">{ENTITY_LABELS[l.entity] ?? l.entity}</div>
                </td>
                <td>{l.summary}<AuditChanges log={l} /></td>
                <td className="small text-muted">{l.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="d-flex justify-content-between align-items-center mt-3 small text-muted">
        <span>{total === 0 ? '0' : `${offset + 1} – ${Math.min(offset + PAGE, total)}`} / {total} dòng</span>
        <div className="d-flex gap-2">
          <button className="btn btn-light border btn-sm" disabled={offset === 0 || loading} onClick={() => setOffset(Math.max(0, offset - PAGE))}>« Mới hơn</button>
          <button className="btn btn-light border btn-sm" disabled={offset + PAGE >= total || loading} onClick={() => setOffset(offset + PAGE)}>Cũ hơn »</button>
        </div>
      </div>
    </div>
  );
};
