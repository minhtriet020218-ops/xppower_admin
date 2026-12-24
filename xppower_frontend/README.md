# XP Power – Frontend (React 19 + Vite 8 + TypeScript)

Xem hướng dẫn đầy đủ ở [README.md](../README.md) thư mục gốc.

```bash
npm install
cp .env.example .env.local   # tuỳ chọn: đổi VITE_PROXY_TARGET nếu backend không chạy cổng 8080
npm run dev                  # http://localhost:5173 (điện thoại cùng mạng: http://<IP-máy>:5173)
npm run build                # -> dist/ (backend tự phục vụ thư mục này)
npm run lint && npm run typecheck
```

| Thư mục | Nội dung |
|---|---|
| `src/config.ts` | Đọc biến `VITE_*` |
| `src/services/` | Gọi API (`api/AxiosClient.ts` xử lý token, lỗi, hết phiên) |
| `src/pages/` | Các trang; `departments/` = HRM, Canteen, Productions |
| `src/components/` | Header, sidebar, modal, toast, panel Trang cá nhân, modal tài sản |
| `src/hooks/useApi.ts` | Gọi API + trạng thái loading/lỗi + huỷ request cũ |
| `src/utils/` | CSV, phân quyền, ngày giờ, tìm kiếm tài sản, thông báo |
