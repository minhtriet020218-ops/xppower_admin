import React, { useState } from 'react';
import { Modal } from './Modal';
import { parseCsv, readFileText, downloadCsv } from '../../utils/csv';
import { errorMessage } from '../../services/api/AxiosClient';
import type { ImportResultDTO } from '../../dtos/AssetDTO';

interface ImportCsvModalProps<Row, Item> {
  title: string;
  /** Tiêu đề cột của file mẫu */
  templateHeaders: string[];
  templateName: string;
  /** Dòng ví dụ trong file mẫu */
  templateExample?: string[];
  /** CSV (đã tách cột) -> danh sách dòng gửi server */
  toRows: (table: string[][]) => Row[];
  /** Mô tả ngắn 1 dòng để xem trước */
  describe: (row: Row) => string;
  onImport: (rows: Row[], mode: 'skip' | 'update') => Promise<ImportResultDTO<Item>>;
  onDone: (result: ImportResultDTO<Item>) => void;
  onClose: () => void;
}

/** Chọn file CSV -> xem trước -> chọn chế độ -> import 1 lần (server báo lỗi theo từng dòng) */
export function ImportCsvModal<Row, Item>({
  title, templateHeaders, templateName, templateExample, toRows, describe, onImport, onDone, onClose,
}: ImportCsvModalProps<Row, Item>) {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [mode, setMode] = useState<'skip' | 'update'>('skip');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResultDTO<Item> | null>(null);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setResult(null); setRows([]);
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setError('Chỉ nhận file .csv. Trong Excel chọn File > Save As > "CSV UTF-8 (Comma delimited)".');
      return;
    }
    try {
      const table = parseCsv(await readFileText(file));
      const parsed = toRows(table);
      if (parsed.length === 0) setError('File không có dòng dữ liệu nào (dòng 1 phải là tiêu đề cột).');
      setFileName(file.name);
      setRows(parsed);
    } catch (err) {
      setError(errorMessage(err, 'Không đọc được file.'));
    }
  };

  const submit = async () => {
    setBusy(true); setError('');
    try {
      const r = await onImport(rows, mode);
      setResult(r);
      onDone(r);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose} maxWidth={640}>
      <div className="d-flex flex-column gap-3">
        <div className="small text-muted">
          File CSV, dòng đầu là tiêu đề cột. Nhận cả file xuất từ hệ thống. Tối đa 5000 dòng / lần.{' '}
          <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => downloadCsv(templateName, templateHeaders, templateExample ? [templateExample] : [])}>
            Tải file mẫu
          </button>
        </div>

        <label className="btn btn-outline-primary fw-bold">
          📂 {fileName ? `Đã chọn: ${fileName}` : 'Chọn file CSV...'}
          <input type="file" accept=".csv,text/csv" className="d-none" onChange={onFile} />
        </label>

        {error && <div className="alert alert-danger py-2 small m-0" role="alert">{error}</div>}

        {rows.length > 0 && !result && (
          <>
            <div className="border rounded-3 p-2 small" style={{ maxHeight: 180, overflowY: 'auto' }}>
              <div className="fw-bold mb-1">Xem trước {Math.min(rows.length, 8)} / {rows.length} dòng:</div>
              <ol className="m-0 ps-3">{rows.slice(0, 8).map((r, i) => <li key={i}>{describe(r)}</li>)}</ol>
            </div>
            <fieldset className="small">
              <legend className="fs-6 fw-bold mb-1">Mã đã tồn tại thì:</legend>
              <div className="form-check">
                <input className="form-check-input" type="radio" id="imp-skip" checked={mode === 'skip'} onChange={() => setMode('skip')} />
                <label className="form-check-label" htmlFor="imp-skip">Bỏ qua (chỉ thêm mới)</label>
              </div>
              <div className="form-check">
                <input className="form-check-input" type="radio" id="imp-update" checked={mode === 'update'} onChange={() => setMode('update')} />
                <label className="form-check-label" htmlFor="imp-update">Cập nhật các ô có dữ liệu (ô trống giữ nguyên giá trị cũ)</label>
              </div>
            </fieldset>
          </>
        )}

        {result && (
          <div className="alert alert-success py-2 small m-0" role="status">
            <div className="fw-bold">Hoàn tất: {result.created} mới · {result.updated} cập nhật · {result.skipped} bỏ qua · {result.errors.length} lỗi</div>
            {result.errors.length > 0 && (
              <ul className="mb-0 mt-1 text-danger" style={{ maxHeight: 160, overflowY: 'auto' }}>
                {result.errors.slice(0, 100).map((e, i) => <li key={i}>Dòng {e.line}{e.code ? ` (${e.code})` : ''}: {e.message}</li>)}
              </ul>
            )}
          </div>
        )}

        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-light border" onClick={onClose}>{result ? 'Đóng' : 'Huỷ'}</button>
          {!result && (
            <button type="button" className="btn btn-primary fw-bold" disabled={busy || rows.length === 0} onClick={submit}>
              {busy ? 'Đang import...' : `Import ${rows.length} dòng`}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
