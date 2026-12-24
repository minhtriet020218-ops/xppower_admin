/** Danh sách ca làm chuẩn, đồng bộ với backend (constants.js) và trang Quản lý Canteen */
export const SHIFTS = ['ca HC', 'ca DL', 'Ca 1', 'Ca 2', 'Ca 3'];

export const UNASSIGNED_SHIFT = '-- Chưa gán --';

/** Tên ca cũ trong bảng nhân sự (bản trước) -> ca chuẩn. Dữ liệu cũ vẫn hiển thị đúng. */
export const LEGACY_SHIFT_ALIASES: Record<string, string> = {
  'Ca 1 (Sáng)': 'Ca 1',
  'Ca 2 (Chiều)': 'Ca 2',
  'Ca 3 (Đêm)': 'Ca 3',
};

export const normalizeShift = (s?: string | null): string => {
  const v = (s ?? '').trim();
  return LEGACY_SHIFT_ALIASES[v] || v;
};

/** Lựa chọn ca cho trang nhân sự: chưa gán + ca chuẩn (+ giá trị đang có nếu là tên cũ) */
export const staffShiftOptions = (current?: string | null): string[] => {
  const list = [UNASSIGNED_SHIFT, ...SHIFTS];
  if (current && !list.includes(current)) list.push(current);
  return list;
};

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const DEPARTMENTS = ['PS Production', 'CUSTOMS', 'Engineering', 'FINANCE', 'QA/QC', 'Canteen', 'HRM', 'IT Department'];
export const POSITIONS = ['Staff', 'Intern', 'Engineer', 'Team Leader', 'Supervisor', 'Manager'];
