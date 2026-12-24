import React, { useMemo, useState } from 'react';
import { HrmService } from '../../../services/HrmService';
import { useApi } from '../../../hooks/useApi';
import { formatDuration, toDateKey } from '../../../utils/personalDate';
import { downloadCsv } from '../../../utils/csv';

type SortKey = 'username' | 'workDays' | 'missingPunchDays' | 'lateDays' | 'leaveDays' | 'totalMinutes';

/** Báo cáo chấm công theo tháng: ngày đủ công, thiếu giờ, đi muộn, nghỉ phép, tổng giờ làm */
export const HrmReportPage: React.FC = () => {
  const [month, setMonth] = useState(() => toDateKey(new Date()).slice(0, 7));
  const [dept, setDept] = useState('');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'username', desc: false });
  const { data, loading, error, reload } = useApi(() => HrmService.getReport(month), [month]);
  const items = useMemo(() => data?.items ?? [], [data]);
  const departments = useMemo(() => Array.from(new Set(items.map((i) => i.department))).sort(), [items]);

  const rows = useMemo(() => {
    const list = items.filter((r) => (!dept || r.department === dept) && (!onlyIssues || r.missingPunchDays > 0 || r.lateDays > 0));
    return [...list].sort((a, b) => {
      const va = a[sort.key]; const vb = b[sort.key];
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return sort.desc ? -cmp : cmp;
    });
  }, [items, dept, onlyIssues, sort]);

  const totals = useMemo(() => rows.reduce((t, r) => ({
    workDays: t.workDays + r.workDays, missing: t.missing + r.missingPunchDays, late: t.late + r.lateDays,
    leave: t.leave + r.leaveDays, minutes: t.minutes + r.totalMinutes,
  }), { workDays: 0, missing: 0, late: 0, leave: 0, minutes: 0 }), [rows]);

  const th = (key: SortKey, label: string) => (
    <th role="button" className="text-nowrap" aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
      onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== 'username' }))}>
      {label} {sort.key === key ? (sort.desc ? '▼' : '▲') : ''}
    </th>
  );

  const exportCsv = () => downloadCsv(`Bao_cao_cham_cong_${month}.csv`,
    ['Tháng', 'Mã NV', 'Họ tên', 'Phòng ban', 'Ca', 'Ngày đủ công', 'Ngày thiếu giờ', 'Số lần đi muộn', 'Ngày nghỉ phép', 'Tổng giờ làm'],
    rows.map((r) => [month, r.username, r.fullName, r.department, r.shift, r.workDays, r.missingPunchDays, r.lateDays, r.leaveDays, formatDuration(r.totalMinutes)]));

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <h2 className="fs-3 fw-bold text-dark m-0">📋 Báo Cáo Chấm Công</h2>
        <div className="d-flex gap-2 align-items-center">
          <input type="month" className="form-control form-control-sm" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Chọn tháng" />
          <button className="btn btn-primary btn-sm fw-bold text-nowrap" onClick={reload} disabled={loading}>🔄 Tải lại</button>
          <button className="btn btn-success btn-sm fw-bold text-nowrap" onClick={exportCsv} disabled={rows.length === 0}>📥 Xuất CSV</button>
        </div>
      </div>
      <p className="small text-muted">Tổng giờ làm đã trừ 60 phút nghỉ trưa/ngày. "Đi muộn" = giờ vào trễ hơn giờ bắt đầu ca quá 5 phút (giờ ca lấy theo cấu hình Canteen).</p>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <div className="row g-3 mb-3">
        {[
          ['Nhân viên', rows.length, 'bg-primary-subtle text-primary-emphasis'],
          ['Ngày đủ công', totals.workDays, 'bg-success-subtle text-success-emphasis'],
          ['Ngày thiếu giờ', totals.missing, 'bg-warning-subtle text-warning-emphasis'],
          ['Lần đi muộn', totals.late, 'bg-danger-subtle text-danger-emphasis'],
          ['Ngày nghỉ phép', totals.leave, 'bg-info-subtle text-info-emphasis'],
          ['Tổng giờ làm', formatDuration(totals.minutes), 'bg-secondary-subtle'],
        ].map(([label, value, cls]) => (
          <div key={String(label)} className="col-6 col-md-4 col-xl-2">
            <div className={`xp-stat text-center ${cls}`}><div className="fs-4 fw-bold">{value}</div><div className="small fw-semibold">{label}</div></div>
          </div>
        ))}
      </div>

      <div className="d-flex flex-wrap gap-3 align-items-center mb-2">
        <select className="form-select form-select-sm w-auto" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Phòng ban">
          <option value="">Tất cả phòng ban</option>
          {departments.map((d) => <option key={d}>{d}</option>)}
        </select>
        <div className="form-check m-0">
          <input id="rp-issues" type="checkbox" className="form-check-input" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />
          <label className="form-check-label small" htmlFor="rp-issues">Chỉ hiện người thiếu giờ / đi muộn</label>
        </div>
      </div>

      <div className="card border-0 shadow-sm rounded-4 overflow-hidden bg-white">
        <div className="table-responsive" style={{ maxHeight: 620 }}>
          <table className="table table-hover align-middle mb-0" style={{ fontSize: 13 }}>
            <thead className="table-light" style={{ position: 'sticky', top: 0 }}>
              <tr>{th('username', 'Mã NV')}<th>Họ tên</th><th>Phòng ban</th><th>Ca</th>{th('workDays', 'Đủ công')}{th('missingPunchDays', 'Thiếu giờ')}{th('lateDays', 'Đi muộn')}{th('leaveDays', 'Nghỉ phép')}{th('totalMinutes', 'Tổng giờ')}</tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-4"><div className="spinner-border spinner-border-sm" role="status" /> Đang tổng hợp...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-4 text-muted">Không có dữ liệu.</td></tr>
              ) : rows.map((r) => (
                <tr key={r.username}>
                  <td className="fw-bold text-primary">{r.username}</td>
                  <td>{r.fullName}</td>
                  <td>{r.department}</td>
                  <td>{r.shift}</td>
                  <td>{r.workDays}</td>
                  <td className={r.missingPunchDays ? 'text-warning-emphasis fw-bold' : ''}>{r.missingPunchDays}</td>
                  <td className={r.lateDays ? 'text-danger fw-bold' : ''}>{r.lateDays}</td>
                  <td>{r.leaveDays}</td>
                  <td>{formatDuration(r.totalMinutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};
