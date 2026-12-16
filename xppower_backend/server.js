const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const pool = require('./db'); // Sử dụng pool chung
const staffController = require('./staffController');
const userController = require('./userController');
const personalController = require('./personalController');
const { initPersonalTables } = require('./personalDb');
const { ASSET_FIELDS, mapAssetRow, cleanValue } = require('./assetMapper');
const {
  signToken, requireAuth, requireAdmin, requireEdit, createLimiter,
  hashPassword, verifyPassword, isHashed,
} = require('./authToken');

// attendanceController hỏng/thiếu không được kéo sập toàn bộ server: các API khác vẫn chạy, API vân tay trả 503.
let attendanceController;
try {
  attendanceController = require('./attendanceController');
} catch (err) {
  console.error('❌ Không nạp được attendanceController.js — API chấm công vân tay tạm tắt:', err.message);
  const unavailable = (req, res) => res.status(503).json({ message: 'Chức năng chấm công vân tay đang tạm ngưng.' });
  attendanceController = new Proxy({}, { get: () => unavailable });
}

const app = express();
const PORT = Number(process.env.PORT) || 8080;

// Tin header X-Forwarded-For chỉ khi request đến từ chính máy này (cloudflared/nginx chạy cùng máy)
app.set('trust proxy', 'loopback');
app.disable('x-powered-by');

// Đặt CORS_ORIGINS="https://a.com,http://localhost:5173" để chỉ cho phép các origin đó; bỏ trống = cho phép tất cả như trước.
const CORS_ORIGINS = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors(CORS_ORIGINS.length ? { origin: CORS_ORIGINS } : undefined));

// Header bảo mật cơ bản (thay cho helmet, không cần cài thêm thư viện)
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});

app.use(express.json({ limit: '1mb' }));

// --- CẤU HÌNH UPLOAD HÌNH ẢNH TÀI SẢN ---
const UPLOAD_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Tên file là UUID ngẫu nhiên (không dùng tên gốc) nên có thể cache vô thời hạn
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true, index: false, dotfiles: 'deny' }));

const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5MB
const IMAGE_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    // Đuôi file lấy theo mimetype đã whitelist, không tin tên file do client gửi
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + IMAGE_EXTENSIONS[file.mimetype]),
  }),
  limits: { fileSize: MAX_IMAGE_SIZE, files: 1, fields: 50 },
  fileFilter: (req, file, cb) => {
    if (IMAGE_EXTENSIONS[file.mimetype]) return cb(null, true);
    cb(new Error('Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF!'));
  },
});

// Middleware nhận 1 file ở field "image" (tùy chọn). Request JSON thông thường vẫn đi qua bình thường.
const uploadImage = (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Ảnh vượt quá 5MB!' : err.message;
    return res.status(400).json({ message });
  });
};

// Xóa file ảnh trên đĩa (best-effort). Chỉ xóa trong thư mục uploads, chống path traversal.
const removeImageFile = async (imageUrl) => {
  if (typeof imageUrl !== 'string' || !imageUrl.startsWith('/uploads/')) return;
  try {
    await fs.promises.unlink(path.join(UPLOAD_DIR, path.basename(imageUrl)));
  } catch (_) { /* file không còn tồn tại thì bỏ qua */ }
};

const isId = (v) => /^\d+$/.test(String(v));
const toInt = (v) => parseInt(v, 10) || 0;

// ============================================================ KHỞI TẠO DATABASE
const initDatabase = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS assets (
      id SERIAL PRIMARY KEY,
      it_asset_code VARCHAR(255) UNIQUE NOT NULL,
      hostname VARCHAR(255),
      category VARCHAR(255),
      product VARCHAR(255),
      production_line VARCHAR(255),
      finance_asset_code VARCHAR(255),
      po_invoice VARCHAR(255),
      serial_number VARCHAR(255),
      computer_description TEXT,
      asset_status VARCHAR(50) DEFAULT 'In Stock',
      staff_code VARCHAR(255),
      assigned_to VARCHAR(255),
      mail_user VARCHAR(255),
      department VARCHAR(255),
      managed_by VARCHAR(255),
      managed_by_group VARCHAR(255),
      purchase_date VARCHAR(255),
      note TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS staff (
      id SERIAL PRIMARY KEY,
      staff_code VARCHAR(50) UNIQUE NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      position VARCHAR(100),
      department VARCHAR(100),
      email VARCHAR(150),
      hire_date VARCHAR(50),
      shift VARCHAR(50),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    -- Bảng users cho trung tâm cài đặt & phân quyền
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      email VARCHAR(150),
      department VARCHAR(100),
      role VARCHAR(20) NOT NULL DEFAULT 'USER',
      status VARCHAR(20) NOT NULL DEFAULT 'Hoạt động',
      password_hash VARCHAR(255) NOT NULL,
      permissions JSONB DEFAULT '[]'::jsonb,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    -- Migration (an toàn với bảng đã có dữ liệu)
    ALTER TABLE assets
      ADD COLUMN IF NOT EXISTS image_url VARCHAR(500),
      ADD COLUMN IF NOT EXISTS mac_address_wireless VARCHAR(50),
      ADD COLUMN IF NOT EXISTS mac_address_lan VARCHAR(50),
      ADD COLUMN IF NOT EXISTS ip_address VARCHAR(100);

    -- Index cho danh sách sắp theo ngày tạo và cho Trang cá nhân (tìm thiết bị theo người dùng)
    CREATE INDEX IF NOT EXISTS idx_assets_created ON assets(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_assets_staff_lower ON assets(lower(staff_code));
    CREATE INDEX IF NOT EXISTS idx_assets_managed_lower ON assets(lower(managed_by));
  `);

  // Seed dữ liệu mẫu nếu bảng trống (EXISTS nhanh hơn COUNT(*) trên bảng lớn)
  const { rows: [empty] } = await pool.query(`
    SELECT NOT EXISTS (SELECT 1 FROM assets) AS assets, NOT EXISTS (SELECT 1 FROM staff) AS staff`);

  if (empty.assets) {
    await pool.query(`
      INSERT INTO assets (
        it_asset_code, hostname, category, product, production_line,
        finance_asset_code, po_invoice, serial_number, computer_description,
        asset_status, staff_code, assigned_to, department
      ) VALUES
      ('ASSET-1215', 'PC-VN-01', 'Laptop', 'Dell Vostro', 'PS Production', 'TOOL-01', 'PO-991', '5KSGHB3', 'Dell Vostro 3400, i7', 'In Stock', 'VN2612246', 'Nguyen Van A', 'PS Production'),
      ('ASSET-1216', 'PC-VN-02', 'Monitor', 'Dell UltraSharp', 'ENG-PS-IDL', 'TOOL-02', 'PO-992', '7X99LP2', 'Man hinh 24 inch', 'In Use', 'VN2612247', 'Tran Van B', 'ENG-PS-IDL'),
      ('ASSET-1217', 'PC-VN-03', 'Desktop', 'HP ProDesk', 'IE-IDL', 'TOOL-03', 'PO-993', 'MXL239', 'HP ProDesk 400', 'In Use', 'VN2612248', 'Le Thi C', 'IE-IDL')
      ON CONFLICT (it_asset_code) DO NOTHING`);
    console.log('🌱 Đã nạp dữ liệu mẫu tài sản!');
  }
  if (empty.staff) {
    await pool.query(`
      INSERT INTO staff (staff_code, full_name, position, department, email, hire_date, shift)
      SELECT
          'VN' || (2610768 + i)::text,
          (ARRAY['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đỗ', 'Bùi'])[floor(random() * 8 + 1)] || ' ' ||
          (ARRAY['Văn', 'Thị', 'Minh', 'Hoàng', 'Thụy', 'Anh', 'Quang', 'Đức'])[floor(random() * 8 + 1)] || ' ' ||
          (ARRAY['Anh', 'Bình', 'Chân', 'Dũng', 'Giang', 'Hà', 'Hùng', 'Linh', 'Mai', 'Nam', 'Tùng', 'Vinh'])[floor(random() * 12 + 1)],
          (ARRAY['Intern', 'Staff', 'Engineer', 'Team Leader', 'Manager'])[floor(random() * 5 + 1)],
          (ARRAY['CUSTOMS', 'PS Production', 'Engineering', 'FINANCE', 'QA/QC'])[floor(random() * 5 + 1)],
          'employee' || i || '@xppower.com',
          TO_CHAR(CURRENT_DATE - (floor(random() * 365)::int * INTERVAL '1 day'), 'DD/MM/YYYY'),
          (ARRAY['Ca 1 (Sáng)', 'Ca 2 (Chiều)', 'Ca 3 (Đêm)', '-- Chưa gán --'])[floor(random() * 4 + 1)]
      FROM generate_series(1, 150) AS s(i)
      ON CONFLICT (staff_code) DO NOTHING`);
    console.log('🌱 Đã nạp tự động 150 nhân viên mẫu vào bảng staff!');
  };
};

const initCanteenDatabase = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS canteen_deadlines (
      id SERIAL PRIMARY KEY,
      shift_name VARCHAR(50) UNIQUE NOT NULL,
      start_time VARCHAR(20),
      end_time VARCHAR(20),
      deadline_hours INT DEFAULT 2
    );

    CREATE TABLE IF NOT EXISTS canteen_dishes (
      id SERIAL PRIMARY KEY,
      dish_name VARCHAR(150) NOT NULL,
      categories TEXT[], -- Mảng các nhóm món (món mặn, món phụ...)
      status VARCHAR(20) DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS canteen_menus (
      id SERIAL PRIMARY KEY,
      menu_date VARCHAR(20) NOT NULL,
      shift_name VARCHAR(50) NOT NULL,
      main_dish VARCHAR(150),
      sub_dish_1 VARCHAR(150),
      sub_dish_2 VARCHAR(150),
      veggie_dish VARCHAR(150),
      soup_dish VARCHAR(150),
      dessert VARCHAR(150),
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS canteen_guest_bookings (
      id SERIAL PRIMARY KEY,
      booking_date VARCHAR(20),
      shift_name VARCHAR(50),
      dish_type VARCHAR(50),
      guest_name VARCHAR(150),
      company VARCHAR(150),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
};

// ============================================================ API CÔNG KHAI
/** Kiểm tra nhanh: mở /api/v1/health, thấy {"status":"ok"} là server + DB đang chạy. */
app.get('/api/v1/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: true, imageUpload: true });
  } catch {
    res.status(503).json({ status: 'degraded', db: false, imageUpload: true });
  }
});

// Giới hạn: 10 lần sai / (IP + username) và 50 lần sai / IP trong 15 phút (chống dò nhiều username từ 1 IP)
const loginLimiter = createLimiter({ max: 10, windowMs: 15 * 60 * 1000 });
const ipLimiter = createLimiter({ max: 50, windowMs: 15 * 60 * 1000 });
const LOGIN_FAILED = 'Tên đăng nhập hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa!';

app.post('/api/v1/auth/login', async (req, res, next) => {
  const body = req.body || {};
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  // Frontend hiện gửi mật khẩu ở field "passwordHash"; nhận thêm "password" cho đúng tên gọi.
  const password = typeof body.passwordHash === 'string' ? body.passwordHash : body.password;
  if (!username || typeof password !== 'string' || !password) {
    return res.status(400).json({ message: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
  }

  const userKey = `${req.ip}|${username.toLowerCase()}`;
  for (const [limiter, key] of [[ipLimiter, req.ip], [loginLimiter, userKey]]) {
    if (limiter.isBlocked(key)) {
      return res.status(429).json({ message: `Đăng nhập sai quá nhiều lần. Thử lại sau ${Math.ceil(limiter.retryAfterSec(key) / 60)} phút.` });
    }
  }

  try {
    const { rows } = await pool.query(
      `SELECT id, username, full_name, role, password_hash FROM users WHERE username = $1 AND status = 'Hoạt động'`,
      [username],
    );
    const user = rows[0];

    // Luôn chạy verifyPassword (kể cả khi không có user) để thời gian phản hồi như nhau -> không dò được username.
    const ok = await verifyPassword(user?.password_hash, password);
    if (!user || !ok) {
      loginLimiter.fail(userKey);
      ipLimiter.fail(req.ip);
      return res.status(401).json({ message: LOGIN_FAILED });
    }
    loginLimiter.reset(userKey);

    // Mật khẩu cũ còn lưu dạng chữ thường -> băm lại ngay (tự chuyển đổi dần, không cần script migration)
    if (!isHashed(user.password_hash)) {
      pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await hashPassword(password), user.id])
        .catch((err) => console.error('Không băm lại được mật khẩu cũ:', err.message));
    }

    return res.status(200).json({
      token: signToken(user), // token có chữ ký HMAC, hết hạn sau 12 giờ
      username: user.username,
      fullName: user.full_name,
      role: user.role,
    });
  } catch (err) {
    next(err);
  }
});

// 🔒 Từ đây trở xuống mọi API /api/v1 đều bắt buộc có token hợp lệ + tài khoản còn hoạt động.
app.use('/api/v1', requireAuth);

// ============================================================ TÀI SẢN
const ASSET_TAB = 'Quản lý tài sản';

app.get('/api/v1/assets', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM assets ORDER BY created_at DESC, id DESC');
    res.json(rows.map(mapAssetRow));
  } catch (err) { next(err); }
});

/**
 * Tạo mới: nhận JSON hoặc multipart/form-data (kèm file ở field "image").
 * imageUrl luôn do server quyết định, không nhận từ client.
 */
app.post('/api/v1/assets', requireEdit(ASSET_TAB), uploadImage, async (req, res, next) => {
  const b = req.body || {};
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
  const itAssetCode = cleanValue(b.itAssetCode);
  if (!itAssetCode) {
    await removeImageFile(imageUrl);
    return res.status(400).json({ message: 'Vui lòng nhập IT Asset Code.' });
  }

  const cols = ASSET_FIELDS.map(([, col]) => col).concat('image_url');
  const values = ASSET_FIELDS.map(([key]) => cleanValue(b[key]) ?? null).concat(imageUrl);
  values[cols.indexOf('asset_status')] ||= 'In Stock';

  try {
    const { rows } = await pool.query(
      `INSERT INTO assets (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
      values,
    );
    res.status(201).json(mapAssetRow(rows[0]));
  } catch (err) {
    await removeImageFile(imageUrl); // không để lại file mồ côi khi tạo thất bại
    if (err.code === '23505') return res.status(409).json({ message: `Mã tài sản "${itAssetCode}" đã tồn tại.` });
    if (err.code === '22001') return res.status(400).json({ message: 'Có trường dữ liệu quá dài.' });
    next(err);
  }
});

/**
 * Cập nhật: chỉ ghi các trường client gửi lên (gửi thiếu không còn bị ghi NULL).
 * Có file mới -> thay ảnh và xóa ảnh cũ. Không có file -> giữ nguyên ảnh hiện tại.
 */
app.put('/api/v1/assets/:id', requireEdit(ASSET_TAB), uploadImage, async (req, res, next) => {
  const { id } = req.params;
  const b = req.body || {};
  const newImageUrl = req.file ? `/uploads/${req.file.filename}` : null;
  const fail = async (status, message) => {
    await removeImageFile(newImageUrl);
    return res.status(status).json({ message });
  };
  if (!isId(id)) return fail(400, 'ID không hợp lệ.');

  const sets = [];
  const values = [];
  for (const [key, col] of ASSET_FIELDS) {
    const v = cleanValue(b[key]);
    if (v === undefined) continue;
    if (key === 'itAssetCode' && !v) return fail(400, 'IT Asset Code không được để trống.');
    values.push(v);
    sets.push(`${col} = $${values.length}`);
  }
  if (newImageUrl) { values.push(newImageUrl); sets.push(`image_url = $${values.length}`); }
  if (sets.length === 0) return fail(400, 'Không có dữ liệu để cập nhật.');
  values.push(id);

  try {
    // CTE lấy ảnh cũ và cập nhật trong CÙNG một câu lệnh (trước đây 2 truy vấn riêng)
    const { rows } = await pool.query(
      `WITH old AS (SELECT id, image_url AS old_image FROM assets WHERE id = $${values.length} FOR UPDATE)
       UPDATE assets a SET ${sets.join(', ')}
         FROM old WHERE a.id = old.id
       RETURNING a.*, old.old_image`,
      values,
    );
    if (rows.length === 0) return fail(404, 'Không tìm thấy tài sản cần sửa!');
    if (newImageUrl && rows[0].old_image !== newImageUrl) await removeImageFile(rows[0].old_image);
    res.json(mapAssetRow(rows[0]));
  } catch (err) {
    await removeImageFile(newImageUrl);
    if (err.code === '23505') return res.status(409).json({ message: 'Mã tài sản đã tồn tại ở thiết bị khác.' });
    if (err.code === '22001') return res.status(400).json({ message: 'Có trường dữ liệu quá dài.' });
    next(err);
  }
});

/** Xóa nhiều tài sản: DELETE /api/v1/assets  body { ids: [...] } */
app.delete('/api/v1/assets', requireEdit(ASSET_TAB), async (req, res, next) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ message: 'Danh sách ID không hợp lệ!' });
  }
  const intIds = [...new Set(ids.filter(isId).map(Number))];
  if (intIds.length === 0) return res.status(400).json({ message: 'Danh sách ID không hợp lệ!' });

  try {
    // DELETE ... RETURNING lấy luôn đường dẫn ảnh, thay cho SELECT rồi DELETE
    const { rows } = await pool.query('DELETE FROM assets WHERE id = ANY($1::int[]) RETURNING id, image_url', [intIds]);
    await Promise.all(rows.map((r) => removeImageFile(r.image_url)));
    res.json({ message: 'Xóa thành công các tài sản đã chọn', deletedIds: rows.map((r) => String(r.id)) });
  } catch (err) { next(err); }
});

// ============================================================ THỐNG KÊ
/** Thống kê Dashboard: các truy vấn độc lập chạy song song thay vì tuần tự */
app.get('/api/v1/dashboard/stats', async (req, res, next) => {
  try {
    const [totals, dept, status, type] = await Promise.all([
      pool.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE asset_status = 'In Use') AS active FROM assets`),
      pool.query(`SELECT COALESCE(department, 'Chưa phân loại') AS name, COUNT(*) AS count FROM assets GROUP BY 1 ORDER BY 2 DESC`),
      pool.query(`SELECT COALESCE(asset_status, 'In Stock') AS status, COUNT(*) AS count FROM assets GROUP BY 1`),
      pool.query(`SELECT COALESCE(category, 'Khác') AS type, COUNT(*) AS count FROM assets GROUP BY 1`),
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

app.get('/api/v1/hrm/stats', async (req, res, next) => {
  try {
    const [total, dept, shift] = await Promise.all([
      pool.query('SELECT COUNT(*) AS count FROM staff'),
      pool.query(`SELECT COALESCE(department, 'Chưa phân loại') AS name, COUNT(*) AS count FROM staff GROUP BY 1 ORDER BY 2 DESC`),
      pool.query(`SELECT COALESCE(shift, '-- Chưa gán --') AS shift, COUNT(*) AS count FROM staff GROUP BY 1`),
    ]);
    res.json({
      totalStaff: toInt(total.rows[0].count),
      forgotCheckIn: 0, // TODO: tính từ attendance_logs khi có quy định ca làm
      forgotCheckOut: 0,
      departmentDistribution: dept.rows.map((r) => ({ name: r.name, count: toInt(r.count) })),
      shiftDistribution: shift.rows.map((r) => ({ shift: r.shift, count: toInt(r.count) })),
    });
  } catch (err) { next(err); }
});

app.get('/api/v1/productions/stats', async (req, res, next) => {
  try {
    const [totals, topLines, categories] = await Promise.all([
      pool.query(`
        SELECT COUNT(*) AS devices,
               COUNT(DISTINCT NULLIF(production_line, '')) AS lines,
               COUNT(DISTINCT NULLIF(category, '')) AS categories
          FROM assets`),
      pool.query(`
        SELECT COALESCE(NULLIF(production_line, ''), 'Khác') AS name, COUNT(*) AS count
          FROM assets GROUP BY 1 ORDER BY 2 DESC LIMIT 10`),
      pool.query(`
        SELECT COALESCE(NULLIF(category, ''), 'Khác') AS category, COUNT(*) AS count
          FROM assets GROUP BY 1 ORDER BY 2 DESC`),
    ]);
    const t = totals.rows[0];
    // Trả số thật (kể cả 0); trước đây DB trống sẽ hiện số giả 161 / 825 / 9.
    res.json({
      totalLines: toInt(t.lines),
      totalDevices: toInt(t.devices),
      totalCategories: toInt(t.categories),
      topLines: topLines.rows.map((r) => ({ name: r.name, count: toInt(r.count) })),
      categoryDistribution: categories.rows.map((r) => ({ category: r.category, count: toInt(r.count) })),
    });
  } catch (err) { next(err); }
});

// ============================================================ NHÂN SỰ (HRM)
app.get('/api/v1/staff', staffController.getStaffList);
app.post('/api/v1/staff', requireEdit('HRM'), staffController.createStaff);
app.put('/api/v1/staff/:id', requireEdit('HRM'), staffController.updateStaff);
app.delete('/api/v1/staff/:id', requireEdit('HRM'), staffController.deleteStaff);

// ============================================================ NGƯỜI DÙNG (chỉ ADMIN)
app.get('/api/v1/users', requireAdmin, userController.getUsers);
app.post('/api/v1/users', requireAdmin, userController.createUser);
app.put('/api/v1/users/:id', requireAdmin, userController.updateUser);
app.delete('/api/v1/users/:id', requireAdmin, userController.deleteUser);

// ============================================================ TRANG CÁ NHÂN
app.get('/api/v1/personal/me', personalController.getMe);
app.get('/api/v1/personal/assets', personalController.getMyAssets);
app.get('/api/v1/personal/attendance', personalController.getAttendance);
app.get('/api/v1/personal/leave-requests', personalController.getLeaveRequests);
app.post('/api/v1/personal/leave-requests', personalController.createLeaveRequest);
app.get('/api/v1/personal/shift-changes', personalController.getShiftChanges);
app.post('/api/v1/personal/shift-changes', personalController.createShiftChange);
app.get('/api/v1/personal/meal-orders', personalController.getMealOrders);
app.post('/api/v1/personal/meal-orders', personalController.createMealOrder);

// ============================================================ CHẤM CÔNG VÂN TAY (WebAuthn)
app.get('/api/v1/attendance/status', attendanceController.getStatus);
app.post('/api/v1/attendance/passkey/register/options', attendanceController.registerOptions);
app.post('/api/v1/attendance/passkey/register/verify', attendanceController.registerVerify);
app.post('/api/v1/attendance/punch/options', attendanceController.punchOptions);
app.post('/api/v1/attendance/punch/verify', attendanceController.punchVerify);
app.delete('/api/v1/attendance/passkeys/:username', requireAdmin, attendanceController.resetPasskeys);

// API không tồn tại -> JSON 404 (không rơi xuống trang HTML của SPA)
app.use('/api', (req, res) => res.status(404).json({ message: 'API không tồn tại.' }));

// ============================================================ GIAO DIỆN ĐÃ BUILD
// Phục vụ frontend (npm run build) cùng địa chỉ với API: chỉ cần mở 1 cổng HTTPS (cần cho vân tay).
const FRONTEND_DIST = path.join(__dirname, '..', 'xppower_frontend', 'dist');
if (fs.existsSync(path.join(FRONTEND_DIST, 'index.html'))) {
  app.use(express.static(FRONTEND_DIST));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/uploads/')) return next();
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

// ⚠️ Error handler PHẢI đứng sau mọi route. Trước đây nó nằm giữa file nên lỗi của
// HRM / staff / users / personal / attendance không được bắt và trả về trang HTML mặc định.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Dữ liệu JSON không hợp lệ.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Dữ liệu gửi lên quá lớn.' });
  console.error(`❌ Lỗi chưa xử lý [${req.method} ${req.originalUrl}]:`, err);
  if (res.headersSent) return;
  res.status(err.status || 500).json({ message: 'Lỗi hệ thống, vui lòng xem log của backend.' });
});

// ============================================================ KHỞI ĐỘNG
// Tạo bảng TUẦN TỰ rồi mới mở cổng: không còn cảnh request đến khi bảng chưa có,
// và bảng có khóa ngoại tới users luôn được tạo sau users.
async function initAll() {
  await pool.query('SELECT 1');
  console.log('✅ Đã kết nối thành công với PostgreSQL!');
  await initDatabase();
  await initCanteenDatabase();
  await initPersonalTables();
}

async function start() {
  try {
    await initAll();
  } catch (err) {
    console.error('❌ Khởi tạo database thất bại, dừng server:', err);
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    console.log(`🚀 Backend server đang chạy tại: http://localhost:${PORT}`);
    console.log(`🖼️  Thư mục lưu ảnh: ${UPLOAD_DIR}`);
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
