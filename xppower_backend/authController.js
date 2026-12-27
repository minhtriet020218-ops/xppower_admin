// xppower_backend/authController.js — đăng nhập, thông tin phiên, đổi mật khẩu
const pool = require('./db');
const { config } = require('./config');
const { logAudit } = require('./audit');
const {
  signToken, createLimiter, hashPassword, verifyPassword, isHashed, normalizePermissions,
} = require('./authToken');

// Giới hạn: 10 lần sai / (IP + username) và 50 lần sai / IP trong 15 phút (chống dò nhiều username từ 1 IP)
const loginLimiter = createLimiter({ max: 10, windowMs: 15 * 60 * 1000 });
const ipLimiter = createLimiter({ max: 50, windowMs: 15 * 60 * 1000 });
const changePwLimiter = createLimiter({ max: 5, windowMs: 15 * 60 * 1000 });
const LOGIN_FAILED = 'Tên đăng nhập hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa!';

const sessionPayload = (u) => ({
  username: u.username,
  fullName: u.full_name,
  role: u.role,
  permissions: normalizePermissions(u.permissions),
});

// POST /api/v1/auth/login  { username, password | passwordHash, rememberMe }
exports.login = async (req, res, next) => {
  const body = req.body || {};
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  // Frontend cũ gửi mật khẩu ở field "passwordHash"; nhận thêm "password" cho đúng tên gọi.
  const password = typeof body.password === 'string' ? body.password : body.passwordHash;
  const remember = body.rememberMe === true;
  if (!username || typeof password !== 'string' || !password) {
    return res.status(400).json({ message: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
  }

  const userKey = `${req.ip}|${username.toLowerCase()}`;
  for (const [limiter, key] of [[ipLimiter, req.ip], [loginLimiter, userKey]]) {
    if (limiter.isBlocked(key)) {
      const min = Math.ceil(limiter.retryAfterSec(key) / 60);
      res.set('Retry-After', String(limiter.retryAfterSec(key)));
      return res.status(429).json({ message: `Đăng nhập sai quá nhiều lần. Thử lại sau ${min} phút.` });
    }
  }

  try {
    const { rows } = await pool.query(
      `SELECT id, username, full_name, role, password_hash, permissions, token_version
         FROM users WHERE username = $1 AND status = 'Hoạt động'`,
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
    const newHash = isHashed(user.password_hash) ? null : await hashPassword(password);
    pool.query('UPDATE users SET last_login_at = now(), password_hash = COALESCE($1, password_hash) WHERE id = $2', [newHash, user.id])
      .catch((err) => console.error('Không cập nhật được thông tin đăng nhập:', err.message));

    const { token, expiresAt } = signToken(user, { remember });
    return res.status(200).json({ token, expiresAt, remember, ...sessionPayload(user) });
  } catch (err) {
    next(err);
  }
};

// GET /api/v1/auth/me — thông tin phiên hiện tại (quyền đọc lại từ DB)
exports.me = (req, res) => {
  res.json({
    username: req.user.username,
    fullName: req.user.fullName,
    role: req.user.role,
    permissions: normalizePermissions(req.user.permissions),
  });
};

// POST /api/v1/auth/logout — token không lưu trên server nên chỉ ghi nhận; client tự xoá token.
exports.logout = (req, res) => res.status(204).end();

// POST /api/v1/auth/change-password { currentPassword, newPassword }
// Đổi xong: tăng token_version => các thiết bị khác bị đăng xuất; trả token mới cho thiết bị hiện tại.
exports.changePassword = async (req, res, next) => {
  const { currentPassword, newPassword, rememberMe } = req.body || {};
  const min = config.auth.minPasswordLength;
  if (typeof currentPassword !== 'string' || !currentPassword) return res.status(400).json({ message: 'Vui lòng nhập mật khẩu hiện tại.' });
  if (typeof newPassword !== 'string' || newPassword.length < min) return res.status(400).json({ message: `Mật khẩu mới tối thiểu ${min} ký tự.` });
  if (newPassword.length > 200) return res.status(400).json({ message: 'Mật khẩu mới quá dài.' });
  if (newPassword === currentPassword) return res.status(400).json({ message: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });

  const key = req.user.username;
  if (changePwLimiter.isBlocked(key)) {
    return res.status(429).json({ message: `Nhập sai quá nhiều lần. Thử lại sau ${Math.ceil(changePwLimiter.retryAfterSec(key) / 60)} phút.` });
  }

  try {
    const { rows } = await pool.query('SELECT id, password_hash FROM users WHERE username = $1', [key]);
    if (!rows[0] || !(await verifyPassword(rows[0].password_hash, currentPassword))) {
      changePwLimiter.fail(key);
      return res.status(400).json({ message: 'Mật khẩu hiện tại không đúng.' });
    }
    changePwLimiter.reset(key);
    const { rows: [u] } = await pool.query(
      `UPDATE users SET password_hash = $1, token_version = token_version + 1 WHERE id = $2
       RETURNING username, full_name, role, permissions, token_version`,
      [await hashPassword(newPassword), rows[0].id],
    );
    logAudit(pool, req, { action: 'change_password', entity: 'auth', entityId: key, summary: `${key} đổi mật khẩu` });
    const { token, expiresAt } = signToken(u, { remember: rememberMe === true });
    res.json({ message: 'Đã đổi mật khẩu. Các thiết bị khác sẽ phải đăng nhập lại.', token, expiresAt, ...sessionPayload(u) });
  } catch (err) { next(err); }
};
