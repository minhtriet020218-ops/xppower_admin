# Nâng cấp v2.0 — những gì đã thay đổi

Mọi chức năng cũ được giữ nguyên (giao diện, bố cục, API cũ, dữ liệu trong DB). Bảng và cột mới được **tự thêm khi khởi động**: không xoá và không sửa dữ liệu có sẵn.

## 1. Lỗi đã sửa

| # | Lỗi ở bản cũ | Đã sửa |
|---|---|---|
| 1 | **Không có env**: `.env` không được đọc, frontend ghi cứng cổng 8080 | `config.js` + `.env.example` + `npm run init-env`; frontend dùng `VITE_*` + proxy (xem README mục 1) |
| 2 | `attendanceController.js` bị hỏng (bản dump ghi `[Binary file]`, `require` lỗi) nên **API chấm công vân tay luôn trả 503** | Viết lại hoàn toàn theo `@simplewebauthn/server` v13, đã chạy thử đăng ký + chấm công bằng authenticator ảo của Chrome |
| 3 | Frontend **không build được**: `npm install` lỗi ERESOLVE (TypeScript 7 so với typescript-eslint), `npm run build` lỗi 9 chỗ TypeScript | Ghim TypeScript `~6.0.3`, sửa kiểu `AppTab`; bật thêm `strict`. Kết quả: 0 lỗi tsc, 0 lỗi eslint (bản cũ 29) |
| 4 | Trang cá nhân: API lỗi (vd đơn nghỉ **trùng ngày**) vẫn báo "Đã gửi" và lưu vào localStorage | Bỏ dữ liệu giả, hiện đúng lỗi của server |
| 5 | Trang cá nhân lấy hồ sơ qua `/api/v1/users` (chỉ ADMIN gọi được) nên user thường bị thiếu thông tin | Dùng `/personal/me`, `/personal/assets` |
| 6 | Mọi lỗi API chỉ hiện "API Error: Unauthorized", không hiện câu của server | `AxiosClient` hiện đúng thông báo tiếng Việt từ server; 401 thì tự về trang đăng nhập |
| 7 | Quản lý nhân sự: trắng trang khi chức vụ / email để trống (`null.toLowerCase()`) | Lọc an toàn với ô trống |
| 8 | Sửa user cũ (permissions `[]`): bảng phân quyền **trống**, không phân quyền được | Ghép với ma trận mặc định |
| 9 | Đổi quyền trong form làm thay đổi luôn ma trận mặc định (mutate object) | Cập nhật bất biến |
| 10 | Xuất PDF ghép HTML thô (dữ liệu chứa `<script>` sẽ chạy được, lỗi XSS); `sanitizeInput` không làm gì | `escapeHtml` thật; bỏ "sanitize" mật khẩu (làm sai mật khẩu có ký tự `&<>`) |
| 11 | Import CSV dùng `split(',')`: ô có dấu phẩy bị vỡ cột; import từng dòng một (N request) | Parser CSV chuẩn RFC 4180 (tự nhận `,` / `;`), nhận diện cột theo tên, 1 request với 1 transaction, báo lỗi theo từng dòng, chọn bỏ qua hoặc cập nhật |
| 12 | Xuất CSV không thoát dấu `"` ở phần lớn cột; ô `=...` bị Excel chạy như công thức | Thoát đúng chuẩn + chặn CSV injection |
| 13 | Production Dashboard: lỗi API thì hiện **số liệu giả** (161 line / 825 thiết bị) | Báo lỗi + nút Thử lại |
| 14 | Sơ đồ tài sản line là **danh sách ghi cứng** trong code (kèm họ tên, email cá nhân) | Tính từ dữ liệu tài sản thật (Managed By Group → Production Line) |
| 15 | Sidebar HRM: các nút Chấm công / Nghỉ phép / Báo cáo không có `onClick` | Sidebar dùng chung, mọi nút đều mở đúng trang |
| 16 | Header luôn ghi "Admin" với mọi người; không có menu trên điện thoại | Hiện họ tên + vai trò thật; thêm menu ☰ cho điện thoại |
| 17 | Canteen: mọi thứ chỉ nằm trong state (tải lại trang là mất), checkbox nhóm món và ô chọn món không nối dữ liệu | Có API thật cho món, menu, hạn chót, cơm khách |
| 18 | "Ghi nhớ đăng nhập" không có tác dụng | Lưu phiên 7 ngày (`REMEMBER_TTL_DAYS`) và không tự đăng xuất khi để yên |
| 19 | Tên ca không thống nhất (`Ca 1 (Sáng)` ở HRM, `Ca 1` ở Trang cá nhân) | Thống nhất ca chuẩn; tên cũ vẫn hiển thị đúng và được quy đổi khi so sánh |
| 20 | Phân trang render **tất cả** số trang; bundle JS > 500KB | Phân trang có "…", chọn số dòng/trang; tách code theo trang (lazy load) |
| 21 | Bootstrap tải qua CDN: mạng nội bộ không có internet thì vỡ giao diện | Cài qua npm, đóng gói cùng bản build |
| 22 | Phiên vẫn còn hiệu lực sau khi đổi mật khẩu / bị khoá (tối đa 12 giờ) | `token_version`: đổi/đặt lại mật khẩu hoặc khoá tài khoản thì mất phiên ngay |

## 2. Tính năng mới (hoàn thiện các nút trước đây chưa làm gì)

**Quản lý tài sản**
- 📜 **History**: lịch sử từng tài sản (ai tạo/sửa trường nào, bàn giao, thu hồi, import, xoá), vẫn xem được sau khi tài sản bị xoá.
- 🤝 **Bàn giao** (gợi ý họ tên/email theo mã NV) và 🔄 **Thu hồi** (chọn trạng thái sau thu hồi). Có thể làm cho nhiều tài sản cùng lúc.
- 🖨️ **In mã tài sản**: in tem QR (3 hoặc 4 cột), lưu được PDF.
- 👁️ **Hiển thị cột**: ẩn/hiện cột, ghi nhớ trên trình duyệt.
- Lọc theo **ngày mua** (ô ngày + nút Lọc trước đây chưa làm gì); bấm đúp vào dòng để sửa; nút xoá ảnh.
- Menu "Xuất nhập dữ liệu" chạy bằng React (không cần Bootstrap JS); có file CSV mẫu.

**HRM**
- ⏰ **Chấm công**: bảng theo ngày (đủ công, thiếu giờ ra/vào, đi muộn, nghỉ phép, chưa chấm), xem chi tiết từng lần quẹt, **chấm công bổ sung** có lý do (lưu nhật ký), xuất CSV.
- 📅 **Nghỉ phép & Đổi ca**: duyệt hoặc từ chối đơn mà nhân viên gửi từ Trang cá nhân (trước đây đơn nằm mãi ở "Chờ duyệt"). Duyệt đổi ca thì **cập nhật luôn ca làm**. Có badge số đơn chờ trên sidebar và chuông 🔔.
- 📋 **Báo cáo tháng**: ngày đủ công, thiếu giờ, đi muộn, ngày nghỉ phép, tổng giờ làm; sắp xếp được, xuất CSV.
- Dashboard: "Quên chấm vào/ra" tính thật từ dữ liệu (trước đây luôn là 0). Thêm thẻ số đơn chờ duyệt.
- Quản lý nhân sự: 📥 **Import** và 📤 **Xuất CSV**, xoá hàng loạt trong 1 request, chọn 20/50/100/200 dòng.

**Canteen**
- Hạn chót đặt cơm theo ca **lưu được** và **được áp dụng** khi nhân viên đặt hoặc huỷ.
- Danh mục món (bật/tắt, xoá), menu theo ngày + ca, xem trước tuần (bấm vào ngày để sửa), cơm khách có số suất.
- 📷 **Quét QR nhận cơm**: máy quét QR hoặc gõ mã NV rồi Enter để xác nhận phát cơm, chặn nhận 2 lần.
- Xuất báo cáo tuần/tháng: bảng tổng hợp (NV + khách + đã nhận) và bảng chi tiết.

**Productions**
- Sơ đồ line từ dữ liệu thật: lọc theo nhóm/line, "Hỏng > 0", "Chưa có quản lý", chế độ Mini, tự cập nhật theo chu kỳ, bấm vào line để xem thiết bị, CSV theo nhóm.
- **Production Lines** (trước đây là trang trống): thống kê từng line theo trạng thái và loại thiết bị.
- **Nhân sự sản xuất** (trước đây là trang trống): danh sách chỉ xem, lọc theo phòng ban, số người theo ca.

**Trang cá nhân**
- 🔐 **Chấm công vân tay** (VÀO/RA), quản lý thiết bị đã đăng ký (tối đa 5), tuỳ chọn giới hạn vị trí văn phòng.
- Lịch hiện **ngày nghỉ phép đã duyệt** và đánh dấu giờ do HRM chấm bổ sung.
- Xem kết quả duyệt (người duyệt + ghi chú); tự **huỷ đơn** khi còn "Chờ duyệt".
- Đặt cơm: báo "Quá hạn" theo hạn chót, **huỷ suất** trước hạn, hiện ✔ Đã nhận, **xem menu tuần thật**.

**Cài đặt & tài khoản**
- 📜 **Lịch sử hệ thống** (audit log): lọc theo đối tượng, hành động, từ khoá; xuất CSV.
- Edit user: **đặt lại mật khẩu**, **xoá vân tay**, xem lần đăng nhập gần nhất; lọc theo trạng thái.
- 🔑 **Đổi mật khẩu** cho mọi người (menu avatar). Đổi xong, các thiết bị khác bị đăng xuất.
- Phân quyền: **ADMIN toàn quyền**. **USER mới tạo mặc định chỉ vào được Trang cá nhân**; admin cấp thêm tab nào (View only / View + Edit) thì USER mới thấy tab đó, tab "Không được phép" bị ẩn và API trả 403. Ngoài Trang cá nhân, USER chỉ xem, không sửa. Áp ở cả API lẫn giao diện (xem README mục 5).
- Nút Back/Forward của trình duyệt chuyển tab (URL dạng `#assets`).

## 3. Cấu trúc code mới (backend)

`server.js` còn phần nối route; logic tách ra từng file:
`config.js` (env) · `schema.js` (tạo bảng/migration) · `authController.js` · `assetController.js` · `hrmController.js` · `canteenController.js` · `productionController.js` · `attendanceController.js` · `audit.js` · `mealRules.js` · `timeUtils.js` · `constants.js` · `test/units.test.js`.

## 4. Lưu ý khi cập nhật từ bản cũ

1. Cần **Node.js 20.19+ hoặc 22.12+** (bản cũ ghi `>=18` nhưng thư viện vân tay v13 đã cần Node 20). Chạy `npm install` lại ở **cả 2 thư mục** (có thêm `bootstrap`, `@simplewebauthn/browser`; TypeScript đổi sang 6.0).
2. Chạy `npm run init-env` trong `xppower_backend`, rồi sửa `.env` theo máy của bạn. Đã có `JWT_SECRET` cố định thì restart server không còn đăng xuất mọi người.
3. **`attendanceController.js` đã được viết lại** vì bản trong file dump không đọc được. Nếu bản trên máy bạn có logic riêng, hãy so sánh trước khi ghi đè.
4. Lần khởi động đầu, server tự thêm bảng `audit_logs` và vài cột mới (`token_version`, `reviewed_by`, `served_at`...). Dữ liệu cũ giữ nguyên. Lịch sử tài sản chỉ có **từ thời điểm nâng cấp** trở đi.
5. Hạn chót đặt cơm mặc định là 2 giờ trước ca (đổi trong Bộ phận → Canteen).

## 5. Đã kiểm thử

- 12 unit test backend (`npm test`): cấu hình, token, mật khẩu, phân quyền, hạn chót, ngày giờ, WebAuthn origin.
- 83 kiểm tra API trên PostgreSQL 16 thật, chạy trên chính DB đang có dữ liệu của bản cũ (kiểm tra migration).
- 24 kiểm tra giao diện trên Chrome (Playwright): đăng nhập, tài sản (tạo, bàn giao, history, in QR, xuất rồi import lại CSV), HRM, Canteen, Productions, Cài đặt, phân quyền ẩn tab, **đăng ký + chấm công vân tay bằng authenticator ảo**, giao diện điện thoại.
- `tsc` strict: 0 lỗi · eslint: 0 lỗi · `vite build`: không cảnh báo.
- Chưa kiểm thử: `docker-compose.yml` (máy kiểm thử không có Docker), và vân tay trên điện thoại thật qua HTTPS.
