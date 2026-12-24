/**
 * Đọc / ghi CSV đúng chuẩn RFC 4180 (ô có dấu phẩy, xuống dòng, dấu "" bên trong).
 * Bản cũ tách cột bằng split(',') nên ô "Dell Vostro 3400, i7" bị vỡ thành 2 cột.
 */

/** Tự nhận dấu phân cách: Excel tiếng Việt thường lưu CSV bằng dấu chấm phẩy ";" */
function detectDelimiter(firstLine: string): string {
  const count = (ch: string) => firstLine.split(ch).length - 1;
  const candidates = [',', ';', '\t'];
  return candidates.reduce((best, ch) => (count(ch) > count(best) ? ch : best), ',');
}

export function parseCsv(text: string, delimiter?: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.slice(0, src.search(/\r?\n/) === -1 ? undefined : src.search(/\r?\n/));
  const sep = delimiter ?? detectDelimiter(firstLine);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === '') inQuotes = true;
    else if (ch === sep) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
  // bỏ dòng trống hoàn toàn
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Chuẩn hoá tên cột để so khớp: bỏ dấu, chữ thường, bỏ ký tự đặc biệt ("PO/Invoice" -> "poinvoice") */
export const normalizeHeader = (h: string): string =>
  h.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Chuyển các dòng CSV thành object theo bảng ánh xạ tên cột -> trường.
 * Cột không nhận ra tên thì rơi về thứ tự cột (tương thích file xuất từ bản cũ).
 * Mỗi object có __line = số dòng trong file để báo lỗi.
 */
export function rowsToObjects<K extends string>(
  rows: string[][],
  columns: { key: K; headers: string[] }[],
): (Partial<Record<K, string>> & { __line: number })[] {
  if (rows.length < 2) return [];
  const header = rows[0].map(normalizeHeader);
  const indexOf = columns.map((col, i) => {
    const found = header.findIndex((h) => col.headers.some((x) => normalizeHeader(x) === h));
    return found !== -1 ? found : (header.every((h) => !columns.some((c) => c.headers.some((x) => normalizeHeader(x) === h))) ? i : -1);
  });
  return rows.slice(1).map((r, idx) => {
    const values: Partial<Record<K, string>> = {};
    columns.forEach((col, i) => {
      const at = indexOf[i];
      if (at !== -1 && r[at] !== undefined) values[col.key] = r[at].trim();
    });
    return { ...values, __line: idx + 2 };
  });
}

/** Chặn "CSV injection": ô bắt đầu bằng = + - @ bị Excel hiểu là công thức */
const guardFormula = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

const csvCell = (v: unknown): string => {
  const s = guardFormula(String(v ?? ''));
  return /[",\r\n;]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (headers: string[], rows: unknown[][]): string =>
  [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');

/** Tải file CSV (có BOM để Excel mở đúng tiếng Việt) */
export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const blob = new Blob(['\uFEFF', toCsv(headers, rows)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Đọc file người dùng chọn thành text (UTF-8) */
export const readFileText = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không đọc được file.'));
    reader.readAsText(file, 'UTF-8');
  });
