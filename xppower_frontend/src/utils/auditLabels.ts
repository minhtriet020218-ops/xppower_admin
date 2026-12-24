/** Nhãn tiếng Việt cho nhật ký hệ thống (audit log) */
export const ENTITY_LABELS: Record<string, string> = {
  asset: 'Tài sản', user: 'Tài khoản', staff: 'Nhân sự', leave: 'Nghỉ phép', shift: 'Đổi ca',
  attendance: 'Chấm công', canteen: 'Canteen', auth: 'Đăng nhập',
};
export const ACTION_LABELS: Record<string, string> = {
  create: 'Tạo mới', update: 'Cập nhật', delete: 'Xoá', import: 'Import', handover: 'Bàn giao', recall: 'Thu hồi',
  approve: 'Duyệt', reject: 'Từ chối', manual_punch: 'Chấm bổ sung', passkey_register: 'Đăng ký vân tay',
  passkey_remove: 'Xoá vân tay', passkey_reset: 'Reset vân tay', change_password: 'Đổi mật khẩu',
};
export const ACTION_CLASS: Record<string, string> = {
  create: 'text-bg-success', import: 'text-bg-success', delete: 'text-bg-danger', reject: 'text-bg-danger', passkey_reset: 'text-bg-danger',
  handover: 'text-bg-primary', approve: 'text-bg-primary', recall: 'text-bg-warning', manual_punch: 'text-bg-warning',
};
