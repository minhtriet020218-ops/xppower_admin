# XP Power – Asset Management (v2.0)

Hệ thống quản lý tài sản IT + nhân sự (HRM) + Canteen + chấm công vân tay cho XP Power Việt Nam.

```
xppower_admin/
├── xppower_backend/    Express 5 + PostgreSQL (API, chấm công WebAuthn, phục vụ luôn giao diện đã build)
├── xppower_frontend/   React 19 + Vite 8 + TypeScript + Bootstrap 5
├── scripts/dev.js      chạy backend + frontend cùng lúc
└── docker-compose.yml  (tuỳ chọn) PostgreSQL bằng Docker
```

Danh sách những gì đã sửa và nâng cấp: xem **[NANG_CAP.md](NANG_CAP.md)**.

---

## 1. Vì sao trước đây "không có env"?

| Phía | Bản cũ | Bản mới |
|---|---|---|
| Backend | Code có `process.env.PGPASSWORD...` nhưng **Node.js không tự đọc file `.env`** và dự án không dùng `dotenv` / `--env-file`. Tạo `.env` cũng vô tác dụng, luôn chạy bằng giá trị ghi cứng (`PGPASSWORD=123`, `JWT_SECRET` ngẫu nhiên nên mỗi lần restart là mọi người bị đăng xuất). | `config.js` tự nạp `xppower_backend/.env` (không cần cài thêm thư viện), kiểm tra cấu hình khi khởi động, in tóm tắt cấu hình. Ở `NODE_ENV=production` thiếu `JWT_SECRET` hoặc còn mật khẩu mặc định thì **không cho chạy**. |
| Frontend | Không đọc biến nào. Địa chỉ API ghi cứng `${hostname}:8080`, nên chạy qua HTTPS/cloudflared (cổng 443) bị gọi sai cổng. | Đọc `VITE_*` từ `.env.local`. Mặc định gọi API **cùng địa chỉ** với trang web: lúc dev đi qua proxy của Vite, lúc chạy thật thì backend phục vụ luôn giao diện. |
| Repo | Không có `.env.example`, không có `.gitignore`. | Có `.env.example` cho cả 2 phía + `.gitignore` (không đưa `.env` thật lên git). |

---

## 2. Cài đặt lần đầu

Yêu cầu: **Node.js 20.19+ hoặc 22.12+** (khuyên dùng 22 LTS — Vite 8 và thư viện vân tay không chạy trên Node 18) và **PostgreSQL ≥ 13**.

```bash
# 1) Tạo database (hoặc: docker compose up -d db)
createdb -U postgres xppower_db

# 2) Cài thư viện cho cả 2 phía + tạo file .env (tự sinh JWT_SECRET)
npm run setup

# 3) Mở xppower_backend/.env, sửa PGPASSWORD... cho đúng máy của bạn

# 4) Chạy backend + frontend
npm run dev
#    -> mở http://localhost:5173

# 5) Database mới chưa có tài khoản nào: nạp admin / 123456 + 50 nhân viên + 200 tài sản
npm run seed:data
```

> Không có `npm` ở thư mục gốc? Vẫn chạy riêng được như trước:
> `cd xppower_backend && npm install && npm run init-env && npm run dev` và
> `cd xppower_frontend && npm install && npm run dev`.

---

## 3. Các biến môi trường quan trọng

### Backend: `xppower_backend/.env` (mẫu đầy đủ trong `.env.example`)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PGHOST` `PGPORT` `PGDATABASE` `PGUSER` `PGPASSWORD` | localhost / 5432 / xppower_db / postgres / 123 | Kết nối PostgreSQL (hoặc dùng `DATABASE_URL`) |
| `JWT_SECRET` | *(trống)* | Khoá ký phiên đăng nhập. `npm run init-env` tự sinh. **Bắt buộc ở production** |
| `PORT` | 8080 | Cổng backend |
| `SESSION_TTL_HOURS` / `REMEMBER_TTL_DAYS` | 12 / 7 | Thời hạn phiên thường / phiên "Ghi nhớ đăng nhập" |
| `CORS_ORIGINS` | *(trống = mọi origin)* | Danh sách domain được gọi API khi frontend ở domain khác |
| `APP_TZ` | Asia/Ho_Chi_Minh | Múi giờ tính ngày công, hạn chót đặt cơm |
| `WEBAUTHN_RP_ID` / `WEBAUTHN_ORIGINS` | *(tự nhận)* | Tên miền dùng cho vân tay khi chạy sau proxy / nhiều domain |
| `OFFICE_LAT` `OFFICE_LNG` `OFFICE_RADIUS_M` | *(tắt)* | Chỉ cho chấm công trong bán kính quanh văn phòng |
| `SEED_SAMPLE_DATA` | true | Tự nạp tài sản/nhân viên mẫu khi bảng trống. Đặt `false` khi chạy thật |

Biến môi trường thật (Windows Service, PM2, Docker...) luôn **được ưu tiên hơn** file `.env`.

### Frontend: `xppower_frontend/.env.local` (copy từ `.env.example`)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `VITE_PROXY_TARGET` | http://localhost:8080 | Backend mà `npm run dev` chuyển tiếp `/api` và `/uploads` tới |
| `VITE_API_BASE_URL` | *(trống = cùng địa chỉ)* | Chỉ đặt khi frontend và backend nằm ở 2 domain khác nhau |
| `VITE_IDLE_TIMEOUT_MINUTES` | 10 | Tự đăng xuất khi không thao tác (0 = tắt; không áp dụng khi "Ghi nhớ đăng nhập") |

Đổi biến xong phải chạy lại `npm run dev` / `npm run build`.

---

## 4. Chạy thật (1 cổng duy nhất)

```bash
npm run build      # build giao diện -> xppower_frontend/dist
npm start          # backend phục vụ cả API lẫn giao diện tại http://<máy-chủ>:8080
```

Điện thoại trong mạng LAN mở `http://<IP-máy-chủ>:8080`.

### Chấm công vân tay cần HTTPS

WebAuthn (vân tay / FaceID / Windows Hello) chỉ chạy trên **https://** hoặc **http://localhost**.
Cách nhanh nhất để có HTTPS là Cloudflare Tunnel:

```bash
cloudflared tunnel --url http://localhost:8080
```

Sau đó mở địa chỉ `https://....trycloudflare.com`, vào **Trang cá nhân → Đăng ký vân tay trên thiết bị này** rồi **Chấm công VÀO / RA**.
Lưu ý: vân tay gắn với **tên miền**. Đổi tên miền thì phải đăng ký lại; nên dùng tên miền cố định và đặt `WEBAUTHN_RP_ID`.
Admin có thể xoá vân tay của 1 người tại **Cài đặt → Edit user → Xoá vân tay đã đăng ký** (khi họ đổi hoặc mất điện thoại).

---

## 5. Phân quyền

| | ADMIN | USER |
|---|---|---|
| **Trang cá nhân**: chấm công vân tay, xin nghỉ, đổi ca, đặt / huỷ cơm, đổi mật khẩu | ✅ | ✅ luôn có (dữ liệu của chính mình) |
| Xem Trang chủ, Tài sản, Bộ phận HRM / Canteen / Productions, Cài đặt | ✅ | Chỉ những tab admin cấp trong ma trận quyền |
| Thêm / sửa / xoá tài sản, bàn giao, thu hồi, import | ✅ | ❌ |
| HRM: nhân sự, duyệt nghỉ phép / đổi ca, chấm công bổ sung | ✅ | ❌ |
| Canteen: món, menu, hạn chót, cơm khách, quét QR phát cơm | ✅ | ❌ |
| Quản lý người dùng, Lịch sử hệ thống | ✅ | ❌ |

**Ma trận quyền** (Cài đặt → tạo user / Edit), áp cho tài khoản USER:

| Giá trị | Ý nghĩa |
|---|---|
| Không được phép | Tab bị ẩn khỏi menu, API trả 403 |
| View only | Xem được tab đó, nút thêm / sửa / xoá bị khoá |
| View + Edit | Như View only (ở các trang ngoài Trang cá nhân, chỉ ADMIN được sửa) |

- **Tài khoản USER mới tạo mặc định chỉ vào được Trang cá nhân.** Admin đổi tab nào sang View only / View + Edit thì USER mới thấy tab đó. Dòng Trang cá nhân luôn là View + Edit, không đổi được.
- Tick **Admin** thì có toàn quyền, ma trận không còn tác dụng.
- Admin đổi quyền thì có hiệu lực ngay ở API; người dùng tải lại trang là menu cập nhật.
- Tài khoản tạo từ bản cũ giữ nguyên ma trận đã lưu; tài khoản mẫu (`npm run seed`) chỉ có Trang cá nhân.
- USER được xem tab nào thì dùng được các thao tác **chỉ đọc** ở tab đó: tìm kiếm, lọc, History, in mã QR, xuất CSV / PDF, báo cáo.
- Quy tắc được áp ở **cả backend** (API trả 403) lẫn giao diện (ẩn tab, khoá nút sửa, thông báo "Chế độ chỉ xem").
- Khoá tài khoản, đổi hoặc đặt lại mật khẩu thì các phiên đang đăng nhập **hết hiệu lực ngay**.

---

## 6. Lệnh hay dùng

| Lệnh (thư mục gốc) | Việc làm |
|---|---|
| `npm run setup` | Cài thư viện 2 phía + tạo `.env` |
| `npm run dev` | Chạy backend (tự restart khi sửa code) + Vite |
| `npm run build` / `npm start` | Build giao diện / chạy bản thật |
| `npm run seed` | Tạo tài khoản mẫu |
| `npm test` | Unit test backend (không cần DB) |
| `npm run check` | Kiểm tra cú pháp backend + eslint + TypeScript frontend |

### Nạp dữ liệu 50 nhân viên + 200 tài sản

```bash
npm run seed:data                      # hoặc: node xppower_backend/scripts/seed-data.js
npm run seed:data -- --keep-samples    # giữ lại dữ liệu mẫu cũ, chỉ thêm mới
```

- Nhân viên có phòng ban, chức vụ, ca, ngày vào làm; mỗi người có 1 tài khoản USER (tên đăng nhập = mã nhân viên, mật khẩu = `SEED_PASSWORD`). Tên người, serial, MAC đều là hư cấu.
- **Xoá dữ liệu mẫu tự sinh của bản cũ**: 150 nhân viên `employee...@xppower.com`, tài khoản "Nhân Viên Test ...", 3 tài sản ASSET-1215/1216/1217. Dữ liệu tự nhập, và tài khoản mẫu đã có chấm công / đơn từ / đặt cơm / vân tay, được giữ lại.
- Chạy lại không bị trùng và không ghi đè. Lỗi giữa chừng thì database giữ nguyên.
- `npm run seed` (20 tài khoản "Nhân Viên Test") vẫn còn, chỉ dùng khi cần tài khoản để test.

### Chạy SQL không cần pgAdmin

Ở thư mục gốc hoặc trong `xppower_backend` (tự dùng database trong `xppower_backend/.env`):

```bash
npm run sql -- "SELECT id, username, role, status FROM users"
npm run sql -- "UPDATE users SET password_hash = 'MatKhauMoi123', token_version = token_version + 1 WHERE username = 'admin'"
npm run sql -- -f duong/dan/file.sql
```

- UPDATE / DELETE thiếu `WHERE` bị chặn để tránh sửa cả bảng; chắc chắn thì thêm `--yes`.
- Trên PowerShell nếu `--` bị nuốt, gọi thẳng: `node scripts/sql.js "SELECT ..."`.

---

## 7. Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `ECONNREFUSED ... 5432` | PostgreSQL chưa chạy hoặc sai `PGHOST`/`PGPORT` |
| `password authentication failed` | Sai `PGUSER`/`PGPASSWORD` trong `xppower_backend/.env` |
| `database "xppower_db" does not exist` | `createdb -U postgres xppower_db` |
| `Found another Vite dev process ... (PID xxxx)` | Đang có 1 Vite khác chạy cho dự án (thường do đã chạy `npm run dev` ở thư mục gốc — lệnh này bật sẵn Vite — rồi lại chạy `npm run dev` trong `xppower_frontend`). Dùng luôn http://localhost:5173, hoặc tắt nó: `taskkill /PID xxxx /T /F` (Windows) / `kill xxxx` (macOS/Linux) |
| `EADDRINUSE :8080` khi chạy backend | Backend cũ còn chạy ngầm. Windows: `netstat -ano \| findstr :8080` để lấy PID rồi `taskkill /PID <PID> /T /F` |
| Giao diện báo "Không kết nối được máy chủ" khi dev | Backend chưa chạy, hoặc `VITE_PROXY_TARGET` sai cổng |
| `npm install` báo `EBADENGINE` / Vite lỗi khi chạy | Node quá cũ: cài Node 22 LTS |
| `npm install` frontend lỗi `ERESOLVE` (bản cũ) | Đã sửa: TypeScript ghim `~6.0.3` vì typescript-eslint chưa hỗ trợ TS 7 |
| Vân tay báo "chỉ hoạt động trên HTTPS" | Mở web qua `https://` (xem mục 4) |
| Đăng nhập xong mỗi lần restart server đều bị đăng xuất | Chưa có `JWT_SECRET` → `npm run init-env` |
