import React from 'react';

/** Thông báo chế độ chỉ xem cho tài khoản USER (chỉ ADMIN được chỉnh sửa các trang ngoài Trang cá nhân) */
export const ReadOnlyNotice: React.FC<{ className?: string }> = ({ className = 'mb-3' }) => (
  <div className={`alert alert-info py-2 px-3 small ${className}`} role="status">
    👁️ <b>Chế độ chỉ xem.</b> Tài khoản USER chỉ được chỉnh sửa <b>Trang cá nhân</b>; muốn thêm / sửa / xoá ở trang này hãy đăng nhập bằng tài khoản <b>ADMIN</b>.
  </div>
);
