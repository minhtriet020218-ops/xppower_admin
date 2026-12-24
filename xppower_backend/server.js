// xppower_backend/server.js — khởi tạo Express, gắn route, phục vụ frontend đã build.
// Cấu hình đọc từ file .env (xem config.js / .env.example).
const { config, validateConfig, describeConfig } = require('./config');
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const pool = require('./db');
const { initCoreTables, initCanteenTables } = require('./schema');
const { initPersonalTables } = require('./personalDb');
const { listAuditLogs } = require('./audit');
const auth = require('./authController');
const assets = require('./assetController');
const staffController = require('./staffController');
const userController = require('./userController');
const personal = require('./personalController');
const hrm = require('./hrmController');
const canteen = require('./canteenController');
const productions = require('./productionController');
const { TABS, requireAuth, requireAdmin, requireEdit, requireView } = require('./authToken');

// attendanceController hỏng/thiếu không được kéo sập toàn bộ server: các API khác vẫn chạy, API vân tay trả 503.
let attendance;
try {
  attendance = require('./attendanceController');
} catch (err) {
  console.error('❌ Không nạp được attendanceController.js — API chấm công vân tay tạm tắt:', err.message);
  const unavailable = (req, res) => res.status(503).json({ message: 'Chức năng chấm công vân tay đang tạm ngưng.' });
  attendance = new Proxy({}, { get: () => unavailable });
}

const app = express();

// Tin header X-Forwarded-For chỉ khi request đến từ proxy tin cậy (mặc định: cloudflared/nginx chạy cùng máy)
app.set('trust proxy', config.trustProxy);
app.disable('x-powered-by');

// CORS_ORIGINS="https://a.com,http://localhost:5173" để chỉ cho phép các origin đó; bỏ trống = cho phép tất cả.
app.use(cors(config.corsOrigins.length ? { origin: config.corsOrigins } : undefined));

// Header bảo mật cơ bản (thay cho helmet, không cần cài thêm thư viện)
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(self), geolocation=(self), publickey-credentials-get=(self), publickey-credentials-create=(self)',
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=15552000');
  next();
});

// Import CSV gửi nhiều dòng một lúc -> nới giới hạn riêng cho 2 route import
app.use(['/api/v1/assets/import', '/api/v1/staff/import'], express.json({ limit: '15mb' }));
app.use(express.json({ limit: '1mb' }));

// Tên file là UUID ngẫu nhiên (không dùng tên gốc) nên có thể cache vô thời hạn
app.use('/uploads', express.static(assets.UPLOAD_DIR, { maxAge: '30d', immutable: true, index: false, dotfiles: 'deny' }));

// ============================================================ API CÔNG KHAI
/** Kiểm tra nhanh: mở /api/v1/health, thấy {"status":"ok"} là server + DB đang chạy. */
app.get('/api/v1/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: true, imageUpload: true, version: require('./package.json').version });
  } catch {
    res.status(503).json({ status: 'degraded', db: false, imageUpload: true });
  }
});

app.post('/api/v1/auth/login', auth.login);

// 🔒 Từ đây trở xuống mọi API /api/v1 đều bắt buộc có token hợp lệ + tài khoản còn hoạt động.
app.use('/api/v1', requireAuth);

// ============================================================ PHIÊN ĐĂNG NHẬP
app.get('/api/v1/auth/me', auth.me);
app.post('/api/v1/auth/logout', auth.logout);
app.post('/api/v1/auth/change-password', auth.changePassword);

// ============================================================ TÀI SẢN
const viewAssets = requireView(TABS.ASSETS);
const editAssets = requireEdit(TABS.ASSETS);
app.get('/api/v1/assets', viewAssets, assets.list);
app.post('/api/v1/assets', editAssets, assets.uploadImage, assets.create);
app.post('/api/v1/assets/import', editAssets, assets.importRows);
app.post('/api/v1/assets/handover', editAssets, assets.handover);
app.post('/api/v1/assets/recall', editAssets, assets.recall);
app.get('/api/v1/assets/:id/history', viewAssets, assets.history);
app.put('/api/v1/assets/:id', editAssets, assets.uploadImage, assets.update);
app.delete('/api/v1/assets', editAssets, assets.remove);

// ============================================================ THỐNG KÊ
/** Thống kê Dashboard: các truy vấn độc lập chạy song song thay vì tuần tự */
const toInt = (v) => parseInt(v, 10) || 0;
app.get('/api/v1/dashboard/stats', requireView(TABS.DASHBOARD), async (req, res, next) => {
  try {
    const [totals, dept, status, type] = await Promise.all([
      pool.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE asset_status = 'In Use') AS active FROM assets`),
      pool.query(`SELECT COALESCE(NULLIF(department, ''), 'Chưa phân loại') AS name, COUNT(*) AS count FROM assets GROUP BY 1 ORDER BY 2 DESC`),
      pool.query(`SELECT COALESCE(asset_status, 'In Stock') AS status, COUNT(*) AS count FROM assets GROUP BY 1 ORDER BY 2 DESC`),
      pool.query(`SELECT COALESCE(NULLIF(category, ''), 'Khác') AS type, COUNT(*) AS count FROM assets GROUP BY 1 ORDER BY 2 DESC`),
    ]);
    const departmentDistribution = dept.rows.map((r) => ({ name: r.name, count: toInt(r.count) }));
    const typeDistribution = type.rows.map((r) => ({ type: r.type, count: toInt(r.count) }));

    res.json({
      totalAssets: toInt(totals.rows[0].total),
      activeAssets: toInt(totals.rows[0].active),
      departmentsCount: departmentDistribution.length,
      deviceTypesCount: typeDistribution.length,
      departmentDistribution,
      statusDistribution: status.rows.map((r) => ({ status: r.status, count: toInt(r.count) })),
      typeDistribution,
    });
  } catch (err) { next(err); }
});

// ============================================================ NHÂN SỰ (HRM)
const viewHrm = requireView(TABS.HRM);
const editHrm = requireEdit(TABS.HRM);
app.get('/api/v1/staff', requireView(TABS.HRM, TABS.PRODUCTION), staffController.getStaffList);
app.post('/api/v1/staff', editHrm, staffController.createStaff);
app.post('/api/v1/staff/import', editHrm, staffController.importStaff);
app.put('/api/v1/staff/:id', editHrm, staffController.updateStaff);
app.delete('/api/v1/staff/:id', editHrm, staffController.deleteStaff);
app.delete('/api/v1/staff', editHrm, staffController.deleteManyStaff);

app.get('/api/v1/hrm/stats', viewHrm, hrm.getStats);
app.get('/api/v1/hrm/pending-counts', viewHrm, hrm.pendingCounts);
app.get('/api/v1/hrm/leave-requests', viewHrm, hrm.listLeaveRequests);
app.patch('/api/v1/hrm/leave-requests/:id', editHrm, hrm.reviewLeaveRequest);
app.get('/api/v1/hrm/shift-changes', viewHrm, hrm.listShiftChanges);
app.patch('/api/v1/hrm/shift-changes/:id', editHrm, hrm.reviewShiftChange);
app.get('/api/v1/hrm/attendance', viewHrm, hrm.attendanceByDate);
app.get('/api/v1/hrm/attendance/logs', viewHrm, hrm.attendanceLogs);
app.post('/api/v1/hrm/attendance/manual', editHrm, hrm.addManualPunch);
app.delete('/api/v1/hrm/attendance/logs/:id', editHrm, hrm.removeManualPunch);
app.get('/api/v1/hrm/reports/attendance', viewHrm, hrm.attendanceReport);

// ============================================================ CANTEEN
const viewCanteen = requireView(TABS.CANTEEN);
const editCanteen = requireEdit(TABS.CANTEEN);
app.get('/api/v1/canteen/config', canteen.getConfig); // mọi người (Trang cá nhân cần hạn chót)
app.get('/api/v1/canteen/menus', canteen.listMenus); // mọi người xem menu tuần
app.put('/api/v1/canteen/deadlines/:shift', editCanteen, canteen.updateDeadline);
app.put('/api/v1/canteen/menus', editCanteen, canteen.saveMenu);
app.get('/api/v1/canteen/dishes', viewCanteen, canteen.listDishes);
app.post('/api/v1/canteen/dishes', editCanteen, canteen.createDish);
app.patch('/api/v1/canteen/dishes/:id', editCanteen, canteen.updateDish);
app.delete('/api/v1/canteen/dishes/:id', editCanteen, canteen.deleteDish);
app.get('/api/v1/canteen/guests', viewCanteen, canteen.listGuests);
app.post('/api/v1/canteen/guests', editCanteen, canteen.createGuest);
app.delete('/api/v1/canteen/guests/:id', editCanteen, canteen.deleteGuest);
app.get('/api/v1/canteen/report', viewCanteen, canteen.report);
app.get('/api/v1/canteen/orders/lookup', viewCanteen, canteen.lookupOrder);
app.post('/api/v1/canteen/orders/serve', editCanteen, canteen.serveOrder);

// ============================================================ PRODUCTIONS
const viewProd = requireView(TABS.PRODUCTION);
app.get('/api/v1/productions/stats', viewProd, productions.getStats);
app.get('/api/v1/productions/map', viewProd, productions.getMap);
app.get('/api/v1/productions/lines', viewProd, productions.getLines);
app.get('/api/v1/productions/assets', viewProd, productions.getAssets);

// ============================================================ NGƯỜI DÙNG & NHẬT KÝ (chỉ ADMIN)
app.get('/api/v1/users', requireAdmin, userController.getUsers);
app.post('/api/v1/users', requireAdmin, userController.createUser);
app.put('/api/v1/users/:id', requireAdmin, userController.updateUser);
app.delete('/api/v1/users/:id', requireAdmin, userController.deleteUser);
app.get('/api/v1/audit-logs', requireAdmin, listAuditLogs);

// ============================================================ TRANG CÁ NHÂN
const viewPersonal = requireView(TABS.PERSONAL);
app.get('/api/v1/personal/me', personal.getMe); // luôn cho phép: Header cần thông tin người đăng nhập
app.get('/api/v1/personal/assets', viewPersonal, personal.getMyAssets);
app.get('/api/v1/personal/attendance', viewPersonal, personal.getAttendance);
app.get('/api/v1/personal/leave-requests', viewPersonal, personal.getLeaveRequests);
app.post('/api/v1/personal/leave-requests', viewPersonal, personal.createLeaveRequest);
app.delete('/api/v1/personal/leave-requests/:id', viewPersonal, personal.cancelLeaveRequest);
app.get('/api/v1/personal/shift-changes', viewPersonal, personal.getShiftChanges);
app.post('/api/v1/personal/shift-changes', viewPersonal, personal.createShiftChange);
app.get('/api/v1/personal/meal-orders', viewPersonal, personal.getMealOrders);
app.post('/api/v1/personal/meal-orders', viewPersonal, personal.createMealOrder);
app.delete('/api/v1/personal/meal-orders/:date', viewPersonal, personal.cancelMealOrder);

// ============================================================ CHẤM CÔNG VÂN TAY (WebAuthn)
app.get('/api/v1/attendance/status', viewPersonal, attendance.getStatus);
app.post('/api/v1/attendance/passkey/register/options', viewPersonal, attendance.registerOptions);
app.post('/api/v1/attendance/passkey/register/verify', viewPersonal, attendance.registerVerify);
app.post('/api/v1/attendance/punch/options', viewPersonal, attendance.punchOptions);
app.post('/api/v1/attendance/punch/verify', viewPersonal, attendance.punchVerify);
app.delete('/api/v1/attendance/my-passkeys/:id', viewPersonal, attendance.removeMyPasskey);
app.delete('/api/v1/attendance/passkeys/:username', requireAdmin, attendance.resetPasskeys);

// API không tồn tại -> JSON 404 (không rơi xuống trang HTML của SPA)
app.use('/api', (req, res) => res.status(404).json({ message: 'API không tồn tại.' }));

// ============================================================ GIAO DIỆN ĐÃ BUILD
// Phục vụ frontend (npm run build) cùng địa chỉ với API: chỉ cần mở 1 cổng HTTPS (cần cho vân tay).
const FRONTEND_DIST = config.frontend.distDir;
const hasFrontend = config.frontend.serve && fs.existsSync(path.join(FRONTEND_DIST, 'index.html'));
if (hasFrontend) {
  // File trong /assets có hash trong tên -> cache lâu; index.html luôn tải mới để nhận bản build mới nhất
  app.use('/assets', express.static(path.join(FRONTEND_DIST, 'assets'), { maxAge: '365d', immutable: true }));
  app.use(express.static(FRONTEND_DIST, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/uploads/')) return next();
    res.set('Cache-Control', 'no-cache');
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

// ⚠️ Error handler PHẢI đứng sau mọi route.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Dữ liệu JSON không hợp lệ.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Dữ liệu gửi lên quá lớn.' });
  console.error(`❌ Lỗi chưa xử lý [${req.method} ${req.originalUrl}]:`, err);
  if (res.headersSent) return;
  res.status(err.status || 500).json({ message: 'Lỗi hệ thống, vui lòng xem log của backend.' });
});

// ============================================================ KHỞI ĐỘNG
// Tạo bảng TUẦN TỰ rồi mới mở cổng: bảng có khóa ngoại tới users luôn được tạo sau users.
async function initAll() {
  await pool.query('SELECT 1');
  console.log('✅ Đã kết nối thành công với PostgreSQL!');
  await initCoreTables();
  await initCanteenTables();
  await initPersonalTables();
}

async function start() {
  const { errors, warnings } = validateConfig();
  warnings.forEach((w) => console.warn(`⚠️  ${w}`));
  if (errors.length) {
    errors.forEach((e) => console.error(`❌ ${e}`));
    console.error('❌ Cấu hình chưa hợp lệ (xem file .env), dừng server.');
    process.exit(1);
  }
  console.log(`⚙️  Cấu hình:\n   ${describeConfig()}`);

  try {
    await initAll();
  } catch (err) {
    console.error('❌ Khởi tạo database thất bại, dừng server:', err.message);
    if (err.code === 'ECONNREFUSED') console.error('   -> PostgreSQL chưa chạy hoặc sai PGHOST/PGPORT trong .env');
    if (err.code === '28P01') console.error('   -> Sai PGUSER/PGPASSWORD trong .env');
    if (err.code === '3D000') console.error(`   -> Chưa có database "${config.db.database}". Tạo bằng: createdb -U ${config.db.user} ${config.db.database}`);
    process.exit(1);
  }

  const server = app.listen(config.port, config.host, () => {
    console.log(`🚀 Backend server đang chạy tại: http://localhost:${config.port}`);
    console.log(`🖼️  Thư mục lưu ảnh: ${assets.UPLOAD_DIR}`);
    console.log(hasFrontend ? `🖥️  Đang phục vụ giao diện từ ${FRONTEND_DIST}` : 'ℹ️  Chưa có bản build giao diện (chạy "npm run build" trong xppower_frontend) — dùng "npm run dev" của frontend.');
  });

  const shutdown = (signal) => {
    console.log(`\n${signal}: đang tắt server...`);
    server.close(() => pool.end().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) start();

module.exports = { app, start, initAll };
