// xppower_backend/authToken.js
// Token đăng nhập có chữ ký HMAC-SHA256 + băm mật khẩu scrypt (không cần thư viện ngoài)
// + middleware xác thực/phân quyền + giới hạn thử sai.
const crypto = require('crypto');
const { promisify } = require('util');
const pool = require('./db');
const { config } = require('./config');

const scrypt = promisify(crypto.scrypt);

// Khoá ký lấy từ JWT_SECRET (file .env). Thiếu thì dùng khoá ngẫu nhiên (server.js đã cảnh báo / chặn ở production).
const SECRET = config.auth.secret || crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = config.auth.sessionTtlHours * 60 * 60 * 1000;
const REMEMBER_TTL_MS = config.auth.rememberTtlDays * 24 * 60 * 60 * 1000;

/** Tên tab — khớp với ma trận phân quyền ở UserManagementSettingPage.tsx */
const TABS = Object.freeze({
  DASHBOARD: 'Trang chủ',
  ASSETS: 'Quản lý tài sản',
  PERSONAL: 'Trang cá nhân',
  SETTINGS: 'Cài đặt',
  HRM: 'HRM',
  PRODUCTION: 'Production',
  CANTEEN: 'Canteen',
});

const PERMISSION = Object.freeze({ EDIT: 'View + Edit', VIEW: 'View only', NONE: 'Không được phép' });

const b64 = (buf) => Buffer.from(buf).toString('base64url');
const sign = (data) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url');

/**
 * Ký token. `v` = token_version của user: tăng lên khi đổi/đặt lại mật khẩu để vô hiệu mọi phiên cũ.
 * remember = true -> phiên dài (REMEMBER_TTL_DAYS), ngược lại SESSION_TTL_HOURS.
 */
function signToken(user, { remember = false } = {}) {
  const exp = Date.now() + (remember ? REMEMBER_TTL_MS : SESSION_TTL_MS);
  const payload = b64(JSON.stringify({ u: user.username, r: user.role, v: user.token_version ?? 0, exp }));
  return { token: `${payload}.${sign(payload)}`, expiresAt: new Date(exp).toISOString() };
}

/** Trả về { username, role, version, exp } nếu token hợp lệ, ngược lại null. requireAuth đọc lại quyền từ DB. */
function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const [payload, sig, extra] = token.split('.');
  if (!payload || !sig || extra !== undefined) return null;
  if (!safeEqual(sign(payload), sig)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.u || typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    return { username: data.u, role: data.r, version: Number(data.v) || 0, exp: data.exp };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- Mật khẩu
// Định dạng lưu: scrypt$<saltB64>$<hashB64>. Mật khẩu cũ (plain text) vẫn đăng nhập được và
// được tự động băm lại ngay lần đăng nhập thành công đầu tiên (xem authController.js).
const SCRYPT_PREFIX = 'scrypt$';
const KEYLEN = 64;

async function hashPassword(plain) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(String(plain), salt, KEYLEN);
  return `${SCRYPT_PREFIX}${salt.toString('base64')}$${hash.toString('base64')}`;
}

const isHashed = (stored) => typeof stored === 'string' && stored.startsWith(SCRYPT_PREFIX);

// Hash giả để thời gian xử lý khi "không có user" giống khi "sai mật khẩu" (chống dò username).
const DUMMY_HASH = `${SCRYPT_PREFIX}${crypto.randomBytes(16).toString('base64')}$${crypto.randomBytes(KEYLEN).toString('base64')}`;

/** So khớp mật khẩu với giá trị trong DB (hỗ trợ cả bản cũ chưa băm). */
async function verifyPassword(stored, plain) {
  if (typeof plain !== 'string') return false;
  const value = stored ?? DUMMY_HASH;
  if (!isHashed(value)) return safeEqual(value, plain);
  const [, saltB64, hashB64] = value.split('$');
  const expected = Buffer.from(hashB64 || '', 'base64');
  if (expected.length !== KEYLEN) return false;
  const actual = await scrypt(plain, Buffer.from(saltB64, 'base64'), KEYLEN);
  return crypto.timingSafeEqual(expected, actual);
}

// ---------------------------------------------------------------- Middleware
/**
 * Bắt buộc đăng nhập: gắn req.user = { username, fullName, role, permissions }.
 * Đọc lại tài khoản từ DB mỗi request để user bị khóa / bị xóa / bị hạ quyền / đổi mật khẩu
 * mất quyền ngay, không phải đợi token hết hạn. Truy vấn theo khóa UNIQUE nên rất nhẹ.
 */
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const claims = header.startsWith('Bearer ') ? verifyToken(header.slice(7)) : null;
  if (!claims) return unauthorized(res);

  try {
    const { rows } = await pool.query(
      'SELECT username, full_name, role, status, permissions, token_version FROM users WHERE username = $1',
      [claims.username],
    );
    const u = rows[0];
    if (!u || u.status !== 'Hoạt động' || (u.token_version ?? 0) !== claims.version) return unauthorized(res);
    req.user = {
      username: u.username,
      fullName: u.full_name,
      role: u.role,
      permissions: Array.isArray(u.permissions) ? u.permissions : [],
    };
    next();
  } catch (err) {
    next(err);
  }
}

const unauthorized = (res) =>
  res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.' });

const forbidden = (res) => res.status(403).json({ message: 'Bạn không có quyền thực hiện thao tác này.' });

/**
 * Quyền SỬA: chỉ ADMIN. USER chỉ được xem các trang, riêng Trang cá nhân (chấm công, nghỉ phép,
 * đổi ca, đặt cơm, đổi mật khẩu) dùng route /personal, /attendance riêng nên không bị chặn ở đây.
 * (Ma trận quyền trong Cài đặt vẫn được lưu nhưng không cấp quyền sửa cho USER.)
 */
// eslint-disable-next-line no-unused-vars
const canEdit = (user, tabName) => user?.role === 'ADMIN';

/**
 * Xem dữ liệu: như bản gốc, mọi tài khoản đã đăng nhập đều được xem mọi tab.
 * Ma trận quyền chỉ quyết định việc SỬA ("View + Edit"); "View only" và "Không được phép" đều = chỉ xem.
 */
// eslint-disable-next-line no-unused-vars
const canView = (user, tabName) => !!user;

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'ADMIN') return forbidden(res);
  next();
}

/** Chỉ cho phép ghi dữ liệu khi tab tương ứng có quyền "View + Edit" (ADMIN luôn được phép). */
function requireEdit(tabName) {
  return (req, res, next) => (canEdit(req.user, tabName) ? next() : forbidden(res));
}

/** Cho phép xem khi ÍT NHẤT một trong các tab không bị đặt "Không được phép". */
function requireView(...tabNames) {
  return (req, res, next) => (tabNames.some((t) => canView(req.user, t)) ? next() : forbidden(res));
}

// ---------------------------------------------------------------- Giới hạn thử sai
/** Giới hạn số lần thử sai theo khóa, lưu trong RAM; tự dọn khóa hết hạn để không rò bộ nhớ. */
function createLimiter({ max, windowMs }) {
  const hits = new Map(); // key -> { count, resetAt }
  const current = (key) => {
    const e = hits.get(key);
    if (e && e.resetAt <= Date.now()) { hits.delete(key); return null; }
    return e || null;
  };
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [k, e] of hits) if (e.resetAt <= now) hits.delete(k);
  }, windowMs);
  sweep.unref();

  return {
    isBlocked: (key) => (current(key)?.count ?? 0) >= max,
    retryAfterSec: (key) => Math.max(1, Math.ceil(((current(key)?.resetAt ?? Date.now()) - Date.now()) / 1000)),
    fail: (key) => {
      const e = current(key);
      if (e) e.count += 1; else hits.set(key, { count: 1, resetAt: Date.now() + windowMs });
    },
    reset: (key) => hits.delete(key),
  };
}

/** So sánh chuỗi không lộ thời gian xử lý */
function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = {
  TABS, PERMISSION,
  signToken, verifyToken, requireAuth, requireAdmin, requireEdit, requireView, canEdit, canView,
  createLimiter, safeEqual, hashPassword, verifyPassword, isHashed,
};
