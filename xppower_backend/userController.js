// xppower_backend/userController.js
// Mọi route ở đây đã qua requireAuth + requireAdmin (xem server.js).
const pool = require('./db');
const { hashPassword } = require('./authToken');

const ROLES = ['ADMIN', 'USER'];
const STATUSES = ['Hoạt động', 'Đã khóa'];
const MIN_PASSWORD = 6;
const USER_COLS = 'id, username, full_name, email, department, role, status, permissions';

const mapUser = (row) => ({
  id: String(row.id),
  username: row.username,
  fullName: row.full_name,
  email: row.email,
  department: row.department,
  role: row.role,
  status: row.status,
  permissions: row.permissions || [],
});

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const isId = (v) => /^\d+$/.test(String(v));

/** Kiểm tra dữ liệu chung cho tạo mới/cập nhật. Trả về thông báo lỗi hoặc null. */
function validate(b) {
  if (!str(b.username) || str(b.username).length > 50) return 'Tên đăng nhập không hợp lệ (1-50 ký tự).';
  if (!str(b.fullName) || str(b.fullName).length > 150) return 'Họ tên không hợp lệ (1-150 ký tự).';
  if (b.role !== undefined && !ROLES.includes(b.role)) return 'Vai trò không hợp lệ.';
  if (b.status !== undefined && !STATUSES.includes(b.status)) return 'Trạng thái không hợp lệ.';
  if (b.permissions !== undefined && !Array.isArray(b.permissions)) return 'Danh sách quyền không hợp lệ.';
  return null;
}

const isUniqueViolation = (err) => err && err.code === '23505';

// 1. Lấy danh sách toàn bộ user (không bao giờ trả password_hash)
exports.getUsers = async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${USER_COLS} FROM users ORDER BY id ASC`);
    res.json(rows.map(mapUser));
  } catch (err) {
    console.error('Lỗi lấy danh sách user:', err);
    res.status(500).json({ message: 'Lỗi máy chủ nội bộ' });
  }
};

// 2. Thêm mới user — bắt buộc có mật khẩu (trước đây bỏ trống sẽ tự đặt "123456")
exports.createUser = async (req, res) => {
  const b = req.body || {};
  const error = validate(b);
  if (error) return res.status(400).json({ message: error });
  if (typeof b.password !== 'string' || b.password.length < MIN_PASSWORD) {
    return res.status(400).json({ message: `Vui lòng nhập mật khẩu (tối thiểu ${MIN_PASSWORD} ký tự).` });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO users (username, full_name, email, department, role, status, password_hash, permissions)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING ${USER_COLS}`,
      [
        str(b.username), str(b.fullName), str(b.email) || null, str(b.department) || null,
        b.role || 'USER', b.status || 'Hoạt động',
        await hashPassword(b.password),
        JSON.stringify(b.permissions || []),
      ],
    );
    res.status(201).json(mapUser(rows[0]));
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ message: 'Tên đăng nhập / Mã nhân viên đã tồn tại.' });
    console.error('Lỗi tạo user:', err);
    res.status(500).json({ message: 'Không thể tạo user.' });
  }
};

// 3. Cập nhật user. Trường nào không gửi thì giữ nguyên; gửi "password" thì đặt lại mật khẩu.
exports.updateUser = async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) return res.status(400).json({ message: 'ID không hợp lệ.' });
  const b = req.body || {};
  const error = validate(b);
  if (error) return res.status(400).json({ message: error });
  if (b.password !== undefined && b.password !== '' && (typeof b.password !== 'string' || b.password.length < MIN_PASSWORD)) {
    return res.status(400).json({ message: `Mật khẩu mới tối thiểu ${MIN_PASSWORD} ký tự.` });
  }

  try {
    const cur = await pool.query('SELECT username FROM users WHERE id = $1', [id]);
    if (cur.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy người dùng' });

    // Không cho admin tự khóa / tự hạ quyền chính mình (tránh mất hết quyền quản trị)
    if (cur.rows[0].username === req.user.username) {
      if ((b.role && b.role !== 'ADMIN') || (b.status && b.status !== 'Hoạt động')) {
        return res.status(400).json({ message: 'Không thể tự khóa hoặc tự bỏ quyền ADMIN của chính mình.' });
      }
    }

    const newHash = b.password ? await hashPassword(b.password) : null;
    const { rows } = await pool.query(
      `UPDATE users SET
         username = $1, full_name = $2,
         email = COALESCE($3, email), department = COALESCE($4, department),
         role = COALESCE($5, role), status = COALESCE($6, status),
         permissions = COALESCE($7::jsonb, permissions),
         password_hash = COALESCE($8, password_hash)
       WHERE id = $9
       RETURNING ${USER_COLS}`,
      [
        str(b.username), str(b.fullName),
        b.email === undefined ? null : str(b.email),
        b.department === undefined ? null : str(b.department),
        b.role ?? null, b.status ?? null,
        b.permissions === undefined ? null : JSON.stringify(b.permissions),
        newHash, id,
      ],
    );
    res.json(mapUser(rows[0]));
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ message: 'Tên đăng nhập đã được dùng cho tài khoản khác.' });
    console.error('Lỗi cập nhật user:', err);
    res.status(500).json({ message: 'Lỗi cập nhật dữ liệu' });
  }
};

// 4. Xóa user
exports.deleteUser = async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) return res.status(400).json({ message: 'ID không hợp lệ.' });
  try {
    const { rows } = await pool.query(
      'DELETE FROM users WHERE id = $1 AND username <> $2 RETURNING id',
      [id, req.user.username],
    );
    if (rows.length === 0) {
      const exists = await pool.query('SELECT 1 FROM users WHERE id = $1', [id]);
      return exists.rows.length
        ? res.status(400).json({ message: 'Không thể tự xóa tài khoản đang đăng nhập.' })
        : res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }
    res.json({ message: 'Đã xóa người dùng thành công' });
  } catch (err) {
    console.error('Lỗi xóa user:', err);
    res.status(500).json({ message: 'Lỗi khi xóa người dùng' });
  }
};
