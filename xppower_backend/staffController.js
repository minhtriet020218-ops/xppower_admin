// xppower_backend/staffController.js
const pool = require('./db');
const { logAudit, diff } = require('./audit');
const { UNASSIGNED_SHIFT } = require('./constants');

const STAFF_FIELDS = [
  ['staffCode', 'staff_code'],
  ['fullName', 'full_name'],
  ['position', 'position'],
  ['department', 'department'],
  ['email', 'email'],
  ['hireDate', 'hire_date'],
  ['shift', 'shift'],
];
const STAFF_KEYS = STAFF_FIELDS.map(([k]) => k);

const mapStaff = (row) => ({
  id: String(row.id),
  staffCode: row.staff_code,
  fullName: row.full_name,
  position: row.position ?? '',
  department: row.department ?? '',
  email: row.email ?? '',
  hireDate: row.hire_date ?? '',
  shift: row.shift ?? UNASSIGNED_SHIFT,
});

const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? v : String(v));
const isId = (v) => /^\d+$/.test(String(v));
const isUniqueViolation = (err) => err && err.code === '23505';

/** Ngày vào làm: chấp nhận YYYY-MM-DD hoặc DD/MM/YYYY (dữ liệu cũ) -> lưu YYYY-MM-DD */
const normalizeDate = (v) => {
  const s = str(v);
  if (!s) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s;
};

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
      [staffCode, fullName, str(b.position), str(b.department), str(b.email), normalizeDate(b.hireDate), str(b.shift) || UNASSIGNED_SHIFT],
    );
    const staff = mapStaff(rows[0]);
    logAudit(pool, req, { action: 'create', entity: 'staff', entityId: staff.staffCode, summary: `Thêm nhân viên ${staff.staffCode} - ${staff.fullName}` });
    res.status(201).json(staff);
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ message: 'Mã nhân viên đã tồn tại.' });
    if (err.code === '22001') return res.status(400).json({ message: 'Có trường dữ liệu quá dài.' });
    console.error('Lỗi thêm nhân viên:', err);
    res.status(500).json({ message: 'Không thể thêm nhân viên.' });
  }
};

// 3. Cập nhật nhân viên — chỉ cập nhật các trường được gửi lên (gửi thiếu trường không bị ghi NULL)
exports.updateStaff = async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) return res.status(400).json({ message: 'ID không hợp lệ.' });
  const b = req.body || {};

  const sets = [];
  const values = [];
  for (const [key, col] of STAFF_FIELDS) {
    if (b[key] === undefined) continue;
    const v = key === 'hireDate' ? normalizeDate(b[key]) : str(b[key]);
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
      `WITH old AS (SELECT * FROM staff WHERE id = $${values.length} FOR UPDATE)
       UPDATE staff s SET ${sets.join(', ')} FROM old WHERE s.id = old.id RETURNING s.*, to_jsonb(old) AS old_row`,
      values,
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy nhân viên' });
    const staff = mapStaff(rows[0]);
    const changes = diff(mapStaff(rows[0].old_row), staff, STAFF_KEYS);
    if (Object.keys(changes).length) {
      logAudit(pool, req, {
        action: 'update', entity: 'staff', entityId: staff.staffCode,
        summary: `Sửa nhân viên ${staff.staffCode}: ${Object.keys(changes).join(', ')}`, details: { changes },
      });
    }
    res.json(staff);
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
    const { rows } = await pool.query('DELETE FROM staff WHERE id = $1 RETURNING staff_code, full_name', [id]);
    if (rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy nhân viên' });
    logAudit(pool, req, { action: 'delete', entity: 'staff', entityId: rows[0].staff_code, summary: `Xoá nhân viên ${rows[0].staff_code} - ${rows[0].full_name}` });
    res.json({ message: 'Đã xóa nhân viên thành công' });
  } catch (err) {
    console.error('Lỗi xóa nhân viên:', err);
    res.status(500).json({ message: 'Lỗi khi xóa nhân viên' });
  }
};

// 5. Xoá nhiều nhân viên trong 1 request: DELETE /api/v1/staff  body { ids }
exports.deleteManyStaff = async (req, res, next) => {
  const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids.filter(isId).map(Number))] : [];
  if (ids.length === 0) return res.status(400).json({ message: 'Danh sách ID không hợp lệ!' });
  try {
    const { rows } = await pool.query('DELETE FROM staff WHERE id = ANY($1::int[]) RETURNING id, staff_code', [ids]);
    if (rows.length) {
      logAudit(pool, req, {
        action: 'delete', entity: 'staff', summary: `Xoá ${rows.length} nhân viên: ${rows.slice(0, 20).map((r) => r.staff_code).join(', ')}${rows.length > 20 ? '…' : ''}`,
      });
    }
    res.json({ message: `Đã xoá ${rows.length} nhân viên.`, deletedIds: rows.map((r) => String(r.id)) });
  } catch (err) { next(err); }
};

// 6. Import CSV: POST /api/v1/staff/import  { rows: StaffDTO[], mode: 'skip' | 'update' }
exports.importStaff = async (req, res, next) => {
  const { rows: input, mode = 'skip' } = req.body || {};
  if (!Array.isArray(input) || input.length === 0) return res.status(400).json({ message: 'File không có dòng dữ liệu nào.' });
  if (input.length > 5000) return res.status(400).json({ message: 'Mỗi lần import tối đa 5000 dòng.' });
  if (!['skip', 'update'].includes(mode)) return res.status(400).json({ message: 'Chế độ import không hợp lệ.' });

  const update = mode === 'update'
    ? `DO UPDATE SET full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), staff.full_name),
         position = COALESCE(NULLIF(EXCLUDED.position, ''), staff.position),
         department = COALESCE(NULLIF(EXCLUDED.department, ''), staff.department),
         email = COALESCE(NULLIF(EXCLUDED.email, ''), staff.email),
         hire_date = COALESCE(NULLIF(EXCLUDED.hire_date, ''), staff.hire_date),
         shift = COALESCE(NULLIF($8, ''), staff.shift)`
    : 'DO NOTHING';
  const sql = `INSERT INTO staff (staff_code, full_name, position, department, email, hire_date, shift)
               VALUES ($1, $2, $3, $4, $5, $6, COALESCE(NULLIF($7, ''), '${UNASSIGNED_SHIFT}'))
               ON CONFLICT (staff_code) ${update}
               RETURNING *, (xmax = 0) AS inserted`;

  const result = { created: 0, updated: 0, skipped: 0, errors: [], items: [] };
  const seen = new Set();
  try {
    await pool.withTransaction(async (db) => {
      for (let i = 0; i < input.length; i++) {
        const r = input[i] || {};
        const line = Number(r.__line) || i + 2;
        const code = str(r.staffCode);
        const name = str(r.fullName);
        if (!code || !name) { result.errors.push({ line, code, message: 'Thiếu mã NV hoặc họ tên' }); continue; }
        if (seen.has(code.toLowerCase())) { result.skipped++; result.errors.push({ line, code, message: 'Trùng mã trong file' }); continue; }
        seen.add(code.toLowerCase());
        const shift = str(r.shift) || '';
        const params = [code, name, str(r.position) || null, str(r.department) || null, str(r.email) || null, normalizeDate(r.hireDate) || null, shift];
        if (mode === 'update') params.push(shift);
        await db.query('SAVEPOINT row_sp');
        try {
          const { rows } = await db.query(sql, params);
          await db.query('RELEASE SAVEPOINT row_sp');
          if (rows.length === 0) { result.skipped++; continue; }
          if (rows[0].inserted) result.created++; else result.updated++;
          result.items.push(mapStaff(rows[0]));
        } catch (err) {
          await db.query('ROLLBACK TO SAVEPOINT row_sp');
          result.errors.push({ line, code, message: err.code === '22001' ? 'Có ô dữ liệu quá dài' : 'Không lưu được dòng này' });
        }
      }
      await logAudit(db, req, {
        action: 'import', entity: 'staff',
        summary: `Import ${input.length} nhân viên: ${result.created} mới, ${result.updated} cập nhật, ${result.skipped} bỏ qua, ${result.errors.length} lỗi`,
      });
    });
    res.json(result);
  } catch (err) { next(err); }
};

exports.mapStaff = mapStaff;
exports._test = { normalizeDate };
