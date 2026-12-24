import React, { useEffect, useMemo, useState } from 'react';
import { ProductionService, type LineGroup, type LineSummary } from '../../../services/ProductionService';
import { errorMessage } from '../../../services/api/AxiosClient';
import { useApi } from '../../../hooks/useApi';
import { Modal } from '../../../components/common/Modal';
import { downloadCsv } from '../../../utils/csv';
import { toast } from '../../../utils/toast';
import type { AssetDTO } from '../../../dtos/AssetDTO';

const ALL = '-- Tất cả nhóm --';
const ALL_LINES = '-- Tất cả line --';
const PALETTE = ['#7C3AED', '#DC2626', '#2563EB', '#059669', '#D97706', '#4F46E5', '#DB2777', '#0EA5E9', '#10B981', '#6366F1', '#0D9488', '#9333EA', '#E11D48', '#EA580C', '#16A34A', '#475569'];

/** Màu cố định theo tên nhóm (cùng nhóm luôn cùng màu giữa các lần tải) */
const colorOf = (name: string) => {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return name === 'Chưa có nhóm' ? '#6B7280' : PALETTE[h % PALETTE.length];
};

const ASSET_CSV_HEADERS = ['IT ASSET-CODE', 'Hostname', 'Category', 'Product', 'Production Line', 'Status', 'Staff Code', 'Assigned To', 'Managed By', 'Managed By Group', 'Serial Number', 'IP Address'];
const assetCsvRow = (a: AssetDTO) => [a.itAssetCode, a.hostname, a.category, a.product, a.productionLine, a.assetStatus, a.staffCode, a.assignedTo, a.managedBy, a.managedByGroup, a.serialNumber, a.ipAddress];

/**
 * Sơ đồ nhóm line -> line -> thiết bị, tính từ dữ liệu tài sản thật:
 * nhóm = "Managed By Group", line = "Production Line", người phụ trách = "Managed By" phổ biến nhất.
 * (Bản cũ là danh sách ghi cứng trong code.)
 */
export const ProductionAssetMapPage: React.FC = () => {
  const { data, loading, error, reload } = useApi(() => ProductionService.getMap(), []);
  const [selectedGroup, setSelectedGroup] = useState(ALL);
  const [selectedLine, setSelectedLine] = useState(ALL_LINES);
  const [filterBroken, setFilterBroken] = useState(false);
  const [filterActive, setFilterActive] = useState(false);
  const [filterNoManager, setFilterNoManager] = useState(false);
  const [isMiniView, setIsMiniView] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshMinutes, setRefreshMinutes] = useState(30);
  const [detail, setDetail] = useState<{ title: string; items: AssetDTO[] | null } | null>(null);

  // Tự động cập nhật theo chu kỳ đã chọn
  useEffect(() => {
    if (!autoRefresh) return;
    const t = window.setInterval(reload, refreshMinutes * 60 * 1000);
    return () => window.clearInterval(t);
  }, [autoRefresh, refreshMinutes, reload]);

  const groups = useMemo(() => data?.groups ?? [], [data]);
  const lineOptions = useMemo(
    () => Array.from(new Set(groups.filter((g) => selectedGroup === ALL || g.groupName === selectedGroup).flatMap((g) => g.lines.map((l) => l.code)))).sort(),
    [groups, selectedGroup],
  );

  const filteredGroups = useMemo(() => groups
    .filter((g) => selectedGroup === ALL || g.groupName === selectedGroup)
    .map((g) => ({
      ...g,
      lines: g.lines.filter((l) => (selectedLine === ALL_LINES || l.code === selectedLine)
        && (!filterBroken || l.broken > 0) && (!filterActive || l.active > 0) && (!filterNoManager || !l.owner)),
    }))
    .filter((g) => g.lines.length > 0), [groups, selectedGroup, selectedLine, filterBroken, filterActive, filterNoManager]);

  const openLine = async (group: LineGroup, line: LineSummary) => {
    setDetail({ title: `${line.code} · ${group.groupName}`, items: null });
    try {
      setDetail({ title: `${line.code} · ${group.groupName}`, items: await ProductionService.getAssets({ line: line.code, group: group.groupName }) });
    } catch (err) { toast.error(errorMessage(err)); setDetail(null); }
  };

  const exportGroup = async (group: LineGroup) => {
    try {
      const items = await ProductionService.getAssets({ group: group.groupName });
      downloadCsv(`Thiet_bi_${group.groupName.replace(/[^\p{L}\p{N}]+/gu, '_')}.csv`, ASSET_CSV_HEADERS, items.map(assetCsvRow));
    } catch (err) { toast.error(errorMessage(err)); }
  };

  return (
    <>
      {/* THANH CÔNG CỤ & BỘ LỌC */}
      <div className="card border-0 shadow-sm p-3 p-md-4 mb-4 rounded-4 bg-white">
        <div className="row g-3 align-items-center">
          <div className="col-12 col-lg-4">
            <h4 className="fw-bold text-dark m-0 d-flex align-items-center gap-2">🌳 Sơ đồ quản lý tài sản line</h4>
            <div className="text-muted small">Nhóm line (Managed By Group) → line (Production Line) → thiết bị</div>
          </div>

          <div className="col-12 col-lg-8">
            <div className="d-flex flex-wrap gap-3 align-items-center justify-content-lg-end">
              <div className="d-flex align-items-center gap-1">
                <span className="small fw-bold text-secondary">Group:</span>
                <select className="form-select form-select-sm fw-bold" style={{ width: '190px' }} value={selectedGroup}
                  onChange={(e) => { setSelectedGroup(e.target.value); setSelectedLine(ALL_LINES); }} aria-label="Nhóm line">
                  <option>{ALL}</option>
                  {groups.map((g) => <option key={g.groupName} value={g.groupName}>{g.groupName}</option>)}
                </select>
              </div>
              <div className="d-flex align-items-center gap-1">
                <span className="small fw-bold text-secondary">Line:</span>
                <select className="form-select form-select-sm" style={{ width: '170px' }} value={selectedLine} onChange={(e) => setSelectedLine(e.target.value)} aria-label="Line">
                  <option>{ALL_LINES}</option>
                  {lineOptions.map((l) => <option key={l}>{l}</option>)}
                </select>
              </div>
              <button className="btn btn-info btn-sm text-white fw-bold px-3 d-flex align-items-center gap-1" style={{ backgroundColor: '#0EA5E9' }} onClick={reload} disabled={loading}>
                🔄 {loading ? 'Đang tải...' : 'Tải lại'}
              </button>
            </div>

            <div className="d-flex flex-wrap gap-3 align-items-center mt-3 pt-2 border-top small text-secondary">
              <span className="fw-bold">Lọc nhanh:</span>
              <label className="d-flex align-items-center gap-1 cursor-pointer">
                <input type="checkbox" className="form-check-input m-0" checked={filterBroken} onChange={(e) => setFilterBroken(e.target.checked)} /> Hỏng {'>'} 0
              </label>
              <label className="d-flex align-items-center gap-1 cursor-pointer">
                <input type="checkbox" className="form-check-input m-0" checked={filterActive} onChange={(e) => setFilterActive(e.target.checked)} /> Dùng {'>'} 0
              </label>
              <label className="d-flex align-items-center gap-1 cursor-pointer">
                <input type="checkbox" className="form-check-input m-0" checked={filterNoManager} onChange={(e) => setFilterNoManager(e.target.checked)} /> Chưa có quản lý
              </label>
              <label className="d-flex align-items-center gap-1 cursor-pointer">
                <input type="checkbox" className="form-check-input m-0" checked={isMiniView} onChange={(e) => setIsMiniView(e.target.checked)} /> Mini
              </label>
              <div className="ms-auto d-flex align-items-center gap-2">
                <label htmlFor="map-auto">Tự động cập nhật</label>
                <input id="map-auto" type="checkbox" className="form-check-input m-0" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />
                <select className="form-select form-select-sm py-0" style={{ width: '90px', fontSize: '11px' }} value={refreshMinutes} disabled={!autoRefresh}
                  onChange={(e) => setRefreshMinutes(Number(e.target.value))} aria-label="Chu kỳ cập nhật">
                  {[5, 15, 30, 60].map((m) => <option key={m} value={m}>{m} phút</option>)}
                </select>
              </div>
            </div>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      {/* 3 THẺ THỐNG KÊ */}
      <div className="row g-3 mb-4 text-center">
        <div className="col-4"><div className="card border-0 shadow-sm p-3 rounded-4 bg-white"><div className="fs-3 fw-bold text-primary">{data?.totalGroups ?? '-'}</div><div className="small text-muted fw-semibold">Nhóm Line</div></div></div>
        <div className="col-4"><div className="card border-0 shadow-sm p-3 rounded-4 bg-white"><div className="fs-3 fw-bold text-success">{data?.totalLines ?? '-'}</div><div className="small text-muted fw-semibold">Tổng Lines</div></div></div>
        <div className="col-4"><div className="card border-0 shadow-sm p-3 rounded-4 bg-white"><div className="fs-3 fw-bold text-warning">{data?.ungroupedLines ?? '-'}</div><div className="small text-muted fw-semibold">Lines chưa nhóm</div></div></div>
      </div>

      {!loading && filteredGroups.length === 0 && (
        <div className="card border-0 shadow-sm p-4 rounded-4 bg-white text-center text-muted">
          {groups.length === 0 ? 'Chưa có tài sản nào. Hãy nhập "Production Line" và "Managed By Group" cho tài sản ở trang Quản lý tài sản.' : 'Không có line nào khớp bộ lọc.'}
        </div>
      )}

      {/* NHÓM LINE & LINE CON */}
      <div className="d-flex flex-column gap-4">
        {filteredGroups.map((group) => (
          <div key={group.groupName} className="card border-0 shadow-sm rounded-4 overflow-hidden bg-white">
            <div className="px-3 px-md-4 py-3 text-white d-flex flex-wrap justify-content-between align-items-center gap-2" style={{ backgroundColor: colorOf(group.groupName) }}>
              <div className="d-flex align-items-center gap-3">
                <div className="bg-white text-dark rounded-circle fw-bold d-flex align-items-center justify-content-center shadow-sm" style={{ width: '32px', height: '32px', fontSize: '14px' }}>
                  {group.groupName.charAt(0)}
                </div>
                <div>
                  <h5 className="m-0 fw-bold fs-6">{group.groupName}</h5>
                  <div className="small text-light opacity-75" style={{ fontSize: '12px' }}>👤 {group.managerName || 'Chưa phân công'}</div>
                </div>
              </div>
              <div className="d-flex flex-wrap align-items-center gap-2">
                <button className="btn btn-dark btn-sm text-white fw-bold px-3 py-1 shadow-sm" style={{ fontSize: '12px', backgroundColor: 'rgba(0,0,0,0.3)', border: 'none' }} onClick={() => exportGroup(group)}>↓ CSV</button>
                <span className="badge bg-white text-dark px-3 py-2 fw-bold shadow-sm" style={{ fontSize: '12px' }}>{group.totalDevices} Thiết bị</span>
                <span className="badge bg-success text-white px-2 py-2 fw-bold" style={{ fontSize: '11px' }} title="Đang dùng">✔ {group.activeCount}</span>
                <span className="badge bg-danger text-white px-2 py-2 fw-bold" style={{ fontSize: '11px' }} title="Hỏng">❌ {group.brokenCount}</span>
                <span className="badge bg-secondary text-white px-2 py-2 fw-bold" style={{ fontSize: '11px' }} title="Khác (kho, dự phòng...)">📦 {group.otherCount}</span>
              </div>
            </div>

            <div className="p-3 bg-light">
              <div className="row g-3">
                {group.lines.map((line) => (
                  <div key={line.code} className={`col-12 ${isMiniView ? 'col-sm-6 col-md-4 col-xl-2' : 'col-md-6 col-xl-3'}`}>
                    <button type="button" className={`card border shadow-sm rounded-3 bg-white h-100 position-relative text-start w-100 ${isMiniView ? 'p-2' : 'p-3'}`} onClick={() => openLine(group, line)} title="Xem danh sách thiết bị">
                      <div className="position-absolute top-0 start-0 w-100 rounded-top" style={{ height: '4px', backgroundColor: colorOf(group.groupName) }} />
                      <div className="d-flex justify-content-between align-items-start mb-2 pt-1 gap-1 w-100">
                        <span className="fw-bold text-dark small text-truncate">{line.code}</span>
                        <span className="badge bg-light text-primary border" style={{ fontSize: '10px' }}>{line.total}</span>
                      </div>
                      {!isMiniView && (
                        <div className="row g-1 text-center my-2 w-100 mx-0">
                          <div className="col-4"><div className="border rounded bg-success bg-opacity-10 py-1"><div className="fw-bold text-success fs-6">{line.active}</div><div className="text-muted" style={{ fontSize: '9px' }}>Dùng</div></div></div>
                          <div className="col-4"><div className="border rounded bg-danger bg-opacity-10 py-1"><div className="fw-bold text-danger fs-6">{line.broken}</div><div className="text-muted" style={{ fontSize: '9px' }}>Hỏng</div></div></div>
                          <div className="col-4"><div className="border rounded bg-secondary bg-opacity-10 py-1"><div className="fw-bold text-secondary fs-6">{line.other}</div><div className="text-muted" style={{ fontSize: '9px' }}>Khác</div></div></div>
                        </div>
                      )}
                      {isMiniView && <div className="small"><span className="text-success">✔{line.active}</span> · <span className="text-danger">❌{line.broken}</span> · <span className="text-secondary">📦{line.other}</span></div>}
                      <div className="border-top pt-2 mt-auto d-flex align-items-center gap-1 text-secondary w-100" style={{ fontSize: '11px' }}>
                        <span>👤</span> <span className={`fw-semibold ${line.owner ? 'text-dark' : 'text-warning-emphasis'}`}>{line.owner || 'Chưa có quản lý'}</span>
                      </div>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {detail && (
        <Modal title={`Thiết bị · ${detail.title}`} onClose={() => setDetail(null)} maxWidth={900}
          footer={detail.items && <button className="btn btn-success btn-sm fw-bold" onClick={() => downloadCsv(`Thiet_bi_${detail.title.replace(/[^\p{L}\p{N}]+/gu, '_')}.csv`, ASSET_CSV_HEADERS, (detail.items ?? []).map(assetCsvRow))}>📥 Xuất CSV</button>}>
          {!detail.items ? <div className="spinner-border spinner-border-sm" role="status" /> : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0 text-nowrap" style={{ fontSize: 13 }}>
                <thead className="table-light"><tr><th>Mã tài sản</th><th>Hostname</th><th>Loại</th><th>Trạng thái</th><th>Người dùng</th><th>Quản lý</th></tr></thead>
                <tbody>
                  {detail.items.map((a) => (
                    <tr key={a.id}>
                      <td className="fw-bold text-primary">{a.itAssetCode}</td><td>{a.hostname || '-'}</td><td>{a.category || '-'}</td>
                      <td><span className={`badge ${a.assetStatus === 'In Use' ? 'bg-success' : a.assetStatus === 'Damaged' ? 'bg-danger' : 'bg-secondary'}`}>{a.assetStatus}</span></td>
                      <td>{a.assignedTo || a.staffCode || '-'}</td><td>{a.managedBy || '-'}</td>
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
