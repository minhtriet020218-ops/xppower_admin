// xppower_backend/staffController.js
const pool = require('./db');

const STAFF_FIELDS = [
  ['staffCode', 'staff_code'],
  ['fullName', 'full_name'],
  ['position', 'position'],
  ['department', 'department'],
  ['email', 'email'],
  ['hireDate', 'hire_date'],
  ['shift', 'shift'],
];

const mapStaff = (row) => ({
  id: String(row.id),
  staffCode: row.staff_code,
  fullName: row.full_name,
  position: row.position,
  department: row.department,
  email: row.email,
  hireDate: row.hire_date,
  shift: row.shift,
});

const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? v : String(v));
const isId = (v) => /^\d+$/.test(String(v));
const isUniqueViolation = (err) => err && err.code === '23505';

// 1. Lấy danh sách nhân viên
exports.getStaffList = async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM staff ORDER BY id DESC');
    res.json(rows.map(mapStaff));
  } catch (err) {
    console.error('Lỗi lấy danh sách nhân viên:', err);
    // Không trả err.message ra ngoài (lộ cấu trúc DB)
    res.status(500).json({ message: 'Lỗi máy chủ khi lấy danh sách nhân viên.' });
  }
};

// 2. Thêm mới nhân viên
exports.createStaff = async (req, res) => {
  const b = req.body || {};
  const staffCode = str(b.staffCode);
  const fullName = str(b.fullName);
  if (!staffCode || staffCode.length > 50) return res.status(400).json({ message: 'Mã nhân viên không hợp lệ (1-50 ký tự).' });
  if (!fullName || fullName.length > 150) return res.status(400).json({ message: 'Họ tên không hợp lệ (1-150 ký tự).' });

  try {
    const { rows } = await pool.query(
      `INSERT INTO staff (staff_code, full_name, position, department, email, hire_date, shift)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [staffCode, fullName, str(b.position), str(b.department), str(b.email), str(b.hireDate), str(b.shift) || '-- Chưa gán --'],
    );
    res.status(201).json(mapStaff(rows[0]));
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ message: 'Mã nhân viên đã tồn tại.' });
    console.error('Lỗi thêm nhân viên:', err);
    res.status(500).json({ message: 'Không thể thêm nhân viên.' });
  }
};

// 3. Cập nhật nhân viên — chỉ cập nhật các trường được gửi lên (gửi thiếu trường không còn bị ghi NULL)
exports.updateStaff = async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) return res.status(400).json({ message: 'ID không hợp lệ.' });
  const b = req.body || {};

  const sets = [];
  const values = [];
  for (const [key, col] of STAFF_FIELDS) {
    if (b[key] === undefined) continue;
    const v = str(b[key]);
    if ((key === 'staffCode' || key === 'fullName') && !v) {
      return res.status(400).json({ message: 'Mã nhân viên và họ tên không được để trống.' });
    }
    values.push(v);
    sets.push(`${col} = $${values.length}`);
  }
  if (sets.length === 0) return res.status(400).json({ message: 'Không có dữ liệu để cập nhật.' });
  values.push(id);

  try {
    const { rows } = await pool.query(
      `UPDATE staff SET ${sets.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values,
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy nhân viên' });
    res.json(mapStaff(rows[0]));
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ message: 'Mã nhân viên đã tồn tại.' });
    console.error('Lỗi cập nhật nhân viên:', err);
    res.status(500).json({ message: 'Lỗi cập nhật dữ liệu' });
  }
};

// 4. Xóa nhân viên
exports.deleteStaff = async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) return res.status(400).json({ message: 'ID không hợp lệ.' });
  try {
    const { rowCount } = await pool.query('DELETE FROM staff WHERE id = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ message: 'Không tìm thấy nhân viên' });
    res.json({ message: 'Đã xóa nhân viên thành công' });
  } catch (err) {
    console.error('Lỗi xóa nhân viên:', err);
    res.status(500).json({ message: 'Lỗi khi xóa nhân viên' });
  }
};
