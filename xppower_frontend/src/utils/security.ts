/**
 * Thoát ký tự HTML khi PHẢI ghép chuỗi HTML thủ công (vd trang in / xuất PDF).
 * Lưu ý: KHÔNG dùng cho dữ liệu gửi lên server hay mật khẩu — React đã tự thoát khi hiển thị,
 * còn server dùng câu lệnh tham số hoá nên không cần "làm sạch" đầu vào.
 */
export const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** @deprecated Giữ tên cũ cho tương thích — dùng escapeHtml. */
export const sanitizeInput = escapeHtml;

/** Chặn bấm đăng nhập liên tục ở phía trình duyệt (backend vẫn có giới hạn riêng, chặt hơn). */
export class RateLimiter {
  private static attempts: number = 0;
  private static lockUntil: number = 0;

  static checkAllowed(): boolean {
    return this.lockUntil <= Date.now();
  }

  static recordFailedAttempt(): void {
    this.attempts += 1;
    if (this.attempts >= 5) {
      this.lockUntil = Date.now() + 60 * 1000; // Khóa 1 phút nếu nhập sai 5 lần liên tiếp
      this.attempts = 0;
    }
  }

  static reset(): void {
    this.attempts = 0;
    this.lockUntil = 0;
  }
}
