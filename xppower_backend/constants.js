// xppower_backend/constants.js — danh mục dùng chung giữa các controller

/** Ca làm việc chuẩn (khớp Trang cá nhân & Canteen) */
const SHIFTS = ['ca HC', 'ca DL', 'Ca 1', 'Ca 2', 'Ca 3'];
const UNASSIGNED_SHIFT = '-- Chưa gán --';

/** Tên ca cũ trong bảng staff (bản trước) -> tên ca chuẩn. Dữ liệu cũ giữ nguyên, chỉ quy đổi khi so sánh. */
const LEGACY_SHIFT_ALIASES = {
  'Ca 1 (Sáng)': 'Ca 1',
  'Ca 2 (Chiều)': 'Ca 2',
  'Ca 3 (Đêm)': 'Ca 3',
};

const normalizeShift = (s) => {
  const v = typeof s === 'string' ? s.trim() : '';
  return LEGACY_SHIFT_ALIASES[v] || v;
};

/** Giờ bắt đầu / kết thúc mặc định của từng ca (Canteen có thể sửa hạn chót) */
const DEFAULT_SHIFT_TIMES = [
  { shift: 'ca HC', start: '08:00', end: '16:30' },
  { shift: 'ca DL', start: '08:00', end: '17:00' },
  { shift: 'Ca 1', start: '06:00', end: '14:00' },
  { shift: 'Ca 2', start: '14:00', end: '22:00' },
  { shift: 'Ca 3', start: '22:00', end: '06:00' },
];

const DISHES = ['Món mặn', 'Món chay'];
const LEAVE_TYPES = ['Phép năm', 'Nghỉ ốm', 'Nghỉ việc riêng', 'Nghỉ không lương'];
const DURATIONS = ['Cả ngày', 'Nửa ngày sáng', 'Nửa ngày chiều'];
const REQUEST_STATUS = Object.freeze({ PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối' });

const ASSET_STATUSES = ['In Stock', 'In Use', 'Damaged', 'Không xác định', 'Write off', 'Retired', 'Backup'];

/** Nhóm món trong danh mục Canteen (key lưu DB, label hiển thị) */
const DISH_CATEGORIES = [
  { key: 'meat_main', label: 'Món mặn chính' },
  { key: 'meat_1', label: 'Món phụ 1' },
  { key: 'meat_2', label: 'Món phụ 2' },
  { key: 'noodle', label: 'Món nước' },
  { key: 'veggie_1', label: 'Món chay 1' },
  { key: 'soup', label: 'Món canh' },
  { key: 'dessert', label: 'Tráng miệng' },
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = {
  SHIFTS, UNASSIGNED_SHIFT, LEGACY_SHIFT_ALIASES, normalizeShift, DEFAULT_SHIFT_TIMES,
  DISHES, LEAVE_TYPES, DURATIONS, REQUEST_STATUS, ASSET_STATUSES, DISH_CATEGORIES, EMAIL_REGEX,
};
