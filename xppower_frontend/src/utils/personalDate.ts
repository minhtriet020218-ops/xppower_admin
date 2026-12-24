/** Các hàm ngày giờ dùng chung cho Trang cá nhân (luôn dùng giờ địa phương, không dùng toISOString) */

export const pad = (n: number): string => String(n).padStart(2, '0');

export const toDateKey = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const toMonthKey = (year: number, monthIndex: number): string =>
  `${year}-${pad(monthIndex + 1)}`;

export const parseDateKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** "07:46" -> 466 (phút trong ngày) */
export const timeToMinutes = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** 485 -> "8h05" */
export const formatDuration = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h${pad(m)}`;
};

/** Liệt kê các ngày từ from đến to (gồm cả hai đầu). Giới hạn để tránh vòng lặp quá lớn. */
export const eachDayBetween = (from: string, to: string, limit = 62): string[] => {
  if (!from || !to) return [];
  const start = parseDateKey(from);
  const end = parseDateKey(to);
  if (end < start) return [];
  const days: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && days.length < limit) {
    days.push(toDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
};

const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export const formatDayLabel = (key: string): string => {
  const d = parseDateKey(key);
  return `${WEEKDAY_LABELS[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};

export const formatDateVN = (key: string): string => {
  const d = parseDateKey(key);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/** Hiển thị ngày dạng DD/MM/YYYY; chấp nhận cả dữ liệu cũ đã ở dạng DD/MM/YYYY */
export const displayDate = (v?: string | null): string => {
  if (!v) return '-';
  return /^\d{4}-\d{2}-\d{2}/.test(v) ? formatDateVN(v.slice(0, 10)) : v;
};

/** Đổi về YYYY-MM-DD cho <input type="date"> (dữ liệu cũ dạng DD/MM/YYYY) */
export const toInputDate = (v?: string | null): string => {
  if (!v) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}` : '';
};

/** "2026-12-16T02:15:26Z" -> "16/12/2026 09:15" (giờ máy người dùng) */
export const formatDateTime = (iso?: string | null): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Thứ hai đầu tuần của ngày key */
export const mondayOf = (key: string): string => {
  const d = parseDateKey(key);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toDateKey(d);
};

export const addDays = (key: string, n: number): string => {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
};
