// xppower_backend/personalController.js
// API Trang cá nhân: hồ sơ, thiết bị, lịch chấm công, xin nghỉ, đổi ca, đặt cơm. Mọi route đã qua requireAuth (req.user).
const pool = require('./db');
const { mapAssetRow } = require('./assetMapper');
const { normalizePermissions } = require('./authToken');
const { TZ, todayKey, isDateKey, isMonthKey, dayDiff } = require('./timeUtils');
const { loadDeadlines, checkDeadline } = require('./mealRules');
const {
  SHIFTS, DISHES, LEAVE_TYPES, DURATIONS, EMAIL_REGEX, REQUEST_STATUS, normalizeShift,
} = require('./constants');

const MAX_LEAVE_DAYS = 60;
const MAX_MEAL_DAYS = 31;
const MAX_MEAL_AHEAD_DAYS = 60;

const bad = (res, message) => res.status(400).json({ message });

const optStr = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

const iso = (v) => (v ? new Date(v).toISOString() : undefined);

/**
 * Chạy fn(client) trong transaction có khóa theo user, để bước "kiểm tra trùng" + "INSERT"
 * không bị 2 request song song (bấm gửi 2 lần) cùng vượt qua.
 */
async function withUserLock(scope, username, fn) {
  return pool.withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${scope}:${username}`]);
    return fn(client);
  });
}

// ---------------------------------------------------------------- Hồ sơ & thiết bị của chính mình
// GET /api/v1/personal/me
exports.getMe = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.username, u.full_name, u.email, u.department, u.role, u.permissions,
              s.staff_code, s.full_name AS staff_name, s.department AS staff_department, s.email AS staff_email, s.position, s.shift
         FROM users u LEFT JOIN staff s ON s.staff_code = u.username
        WHERE u.username = $1`,
      [req.user.username],
    );
    const r = rows[0];
    if (!r) return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    res.json({
      username: r.username,
      fullName: r.staff_name || r.full_name || r.username,
      email: r.email || r.staff_email || '',
      department: r.staff_department || r.department || '-',
      position: r.position || '-',
      shift: r.shift || '-',
      role: r.role,
      isStaff: !!r.staff_code,
      permissions: normalizePermissions(r.permissions),
    });
  } catch (err) {
    console.error('Lỗi lấy hồ sơ cá nhân:', err);
    res.status(500).json({ message: 'Không thể tải hồ sơ cá nhân.' });
  }
};

// GET /api/v1/personal/assets -> { owned, managed }
exports.getMyAssets = async (req, res) => {
  try {
    const me = await pool.query('SELECT username, full_name, email FROM users WHERE username = $1', [req.user.username]);
    const u = me.rows[0];
    if (!u) return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });

    // Hai truy vấn độc lập -> chạy song song
    const [owned, managed] = await Promise.all([
      pool.query(
        `SELECT * FROM assets
          WHERE lower(staff_code) = lower($1) OR ($2 <> '' AND lower(mail_user) = lower($2))
          ORDER BY created_at DESC`,
        [u.username, u.email || ''],
      ),
      pool.query(
        `SELECT * FROM assets
          WHERE lower(managed_by) IN (lower($1), lower($2))
          ORDER BY created_at DESC`,
        [u.username, u.full_name || u.username],
      ),
    ]);
    res.json({ owned: owned.rows.map(mapAssetRow), managed: managed.rows.map(mapAssetRow) });
  } catch (err) {
    console.error('Lỗi lấy thiết bị cá nhân:', err);
    res.status(500).json({ message: 'Không thể tải danh sách thiết bị.' });
  }
};

// ---------------------------------------------------------------- Chấm công (xem lịch)
// GET /api/v1/personal/attendance?month=YYYY-MM
// Giờ vào = lần quẹt đầu tiên trong ngày, giờ ra = lần quẹt cuối (chỉ khi có từ 2 lần quẹt).
exports.getAttendance = async (req, res) => {
  const month = String(req.query.month || '');
  if (!isMonthKey(month)) return bad(res, 'Tháng không hợp lệ (định dạng YYYY-MM).');
  try {
    const [att, leaves] = await Promise.all([
      pool.query(
        `SELECT to_char((punched_at AT TIME ZONE $1)::date, 'YYYY-MM-DD') AS date,
                to_char(MIN(punched_at AT TIME ZONE $1), 'HH24:MI') AS check_in,
                CASE WHEN COUNT(*) > 1 THEN to_char(MAX(punched_at AT TIME ZONE $1), 'HH24:MI') END AS check_out,
                COUNT(*)::int AS punches,
                bool_or(method <> 'passkey') AS has_manual
           FROM attendance_logs
          WHERE username = $2
            AND (punched_at AT TIME ZONE $1) >= $3::date
            AND (punched_at AT TIME ZONE $1) < ($3::date + INTERVAL '1 month')
          GROUP BY 1
          ORDER BY 1`,
        [TZ, req.user.username, `${month}-01`],
      ),
      // Ngày nghỉ phép đã duyệt trong tháng -> hiển thị trên lịch
      pool.query(
        `SELECT to_char(d::date, 'YYYY-MM-DD') AS date, l.leave_type, l.duration
           FROM leave_requests l,
                generate_series(GREATEST(l.from_date, $2::date), LEAST(l.to_date, ($2::date + INTERVAL '1 month - 1 day')::date), INTERVAL '1 day') d
          WHERE l.username = $1 AND l.status = $3
            AND l.from_date < ($2::date + INTERVAL '1 month') AND l.to_date >= $2::date`,
        [req.user.username, `${month}-01`, REQUEST_STATUS.APPROVED],
      ),
    ]);
    const byDate = new Map(att.rows.map((r) => [r.date, {
      date: r.date, checkIn: r.check_in, checkOut: r.check_out, punches: r.punches, manual: r.has_manual,
    }]));
    for (const l of leaves.rows) {
      const rec = byDate.get(l.date) || { date: l.date, checkIn: null, checkOut: null };
      rec.leave = `${l.leave_type} · ${l.duration}`;
      byDate.set(l.date, rec);
    }
    res.json([...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1)));
  } catch (err) {
    console.error('Lỗi lấy chấm công:', err);
    res.status(500).json({ message: 'Không thể tải dữ liệu chấm công.' });
  }
};

// ---------------------------------------------------------------- Nghỉ phép
const mapLeave = (r) => ({
  id: String(r.id),
  managerEmail: r.manager_email,
  leaderEmail: r.leader_email || undefined,
  supervisorEmail: r.supervisor_email || undefined,
  leaveType: r.leave_type,
  duration: r.duration,
  fromDate: r.from_date,
  toDate: r.to_date,
  reason: r.reason || undefined,
  status: r.status,
  createdAt: new Date(r.created_at).toISOString(),
  reviewedBy: r.reviewed_by || undefined,
  reviewedAt: iso(r.reviewed_at),
  reviewNote: r.review_note || undefined,
});

/** Cột của leave_requests; alias để dùng khi JOIN với users/staff (tránh trùng tên cột status, created_at...) */
const leaveCols = (a = '') => {
  const p = a ? `${a}.` : '';
  return `${p}id, ${p}manager_email, ${p}leader_email, ${p}supervisor_email, ${p}leave_type, ${p}duration,
  to_char(${p}from_date, 'YYYY-MM-DD') AS from_date, to_char(${p}to_date, 'YYYY-MM-DD') AS to_date,
  ${p}reason, ${p}status, ${p}created_at, ${p}reviewed_by, ${p}reviewed_at, ${p}review_note`;
};
const LEAVE_COLS = leaveCols();

exports.leaveCols = leaveCols;
exports.mapLeave = mapLeave;

exports.getLeaveRequests = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${LEAVE_COLS} FROM leave_requests WHERE username = $1 ORDER BY created_at DESC LIMIT 100`,
      [req.user.username],
    );
    res.json(rows.map(mapLeave));
  } catch (err) {
    console.error('Lỗi lấy đơn nghỉ phép:', err);
    res.status(500).json({ message: 'Không thể tải danh sách nghỉ phép.' });
  }
};

exports.createLeaveRequest = async (req, res) => {
  const b = req.body || {};
  const managerEmail = optStr(b.managerEmail);
  const leaderEmail = optStr(b.leaderEmail);
  const supervisorEmail = optStr(b.supervisorEmail);
  const reason = optStr(b.reason);

  if (!managerEmail || !EMAIL_REGEX.test(managerEmail) || managerEmail.length > 150) return bad(res, 'Email quản lý không hợp lệ.');
  if (leaderEmail && (!EMAIL_REGEX.test(leaderEmail) || leaderEmail.length > 150)) return bad(res, 'Email Leader không hợp lệ.');
  if (supervisorEmail && (!EMAIL_REGEX.test(supervisorEmail) || supervisorEmail.length > 150)) return bad(res, 'Email Supervisor không hợp lệ.');
  if (!LEAVE_TYPES.includes(b.leaveType)) return bad(res, 'Loại phép không hợp lệ.');
  if (!DURATIONS.includes(b.duration)) return bad(res, 'Thời gian nghỉ không hợp lệ.');
  if (!isDateKey(b.fromDate) || !isDateKey(b.toDate)) return bad(res, 'Ngày nghỉ không hợp lệ.');
  if (b.toDate < b.fromDate) return bad(res, 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
  if (b.fromDate < todayKey()) return bad(res, 'Không thể xin nghỉ cho ngày đã qua.');
  if (dayDiff(b.fromDate, b.toDate) + 1 > MAX_LEAVE_DAYS) return bad(res, `Mỗi đơn nghỉ tối đa ${MAX_LEAVE_DAYS} ngày.`);
  if (reason && reason.length > 300) return bad(res, 'Lý do tối đa 300 ký tự.');
  if (b.duration !== 'Cả ngày' && b.fromDate !== b.toDate) return bad(res, 'Nghỉ nửa ngày chỉ áp dụng cho một ngày duy nhất.');

  try {
    const row = await withUserLock('leave', req.user.username, async (db) => {
      const overlap = await db.query(
        `SELECT 1 FROM leave_requests
          WHERE username = $1 AND status <> $4 AND from_date <= $3::date AND to_date >= $2::date LIMIT 1`,
        [req.user.username, b.fromDate, b.toDate, REQUEST_STATUS.REJECTED],
      );
      if (overlap.rows.length > 0) return null;
      const { rows } = await db.query(
        `INSERT INTO leave_requests (username, manager_email, leader_email, supervisor_email, leave_type, duration, from_date, to_date, reason)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         RETURNING ${LEAVE_COLS}`,
        [req.user.username, managerEmail, leaderEmail, supervisorEmail, b.leaveType, b.duration, b.fromDate, b.toDate, reason],
      );
      return rows[0];
    });
    if (!row) return res.status(409).json({ message: 'Khoảng ngày này trùng với một đơn nghỉ khác của bạn.' });
    res.status(201).json(mapLeave(row));
  } catch (err) {
    console.error('Lỗi tạo đơn nghỉ phép:', err);
    res.status(500).json({ message: 'Không thể gửi đơn nghỉ phép.' });
  }
};

// DELETE /api/v1/personal/leave-requests/:id — tự huỷ đơn khi còn "Chờ duyệt"
exports.cancelLeaveRequest = async (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return bad(res, 'ID không hợp lệ.');
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM leave_requests WHERE id = $1 AND username = $2 AND status = $3',
      [req.params.id, req.user.username, REQUEST_STATUS.PENDING],
    );
    if (!rowCount) return res.status(409).json({ message: 'Chỉ huỷ được đơn của bạn đang ở trạng thái "Chờ duyệt".' });
    res.json({ message: 'Đã huỷ đơn nghỉ phép.' });
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Đổi ca
const mapShift = (r) => ({
  id: String(r.id),
  currentShift: r.current_shift,
  desiredShift: r.desired_shift,
  reason: r.reason,
  status: r.status,
  createdAt: new Date(r.created_at).toISOString(),
  reviewedBy: r.reviewed_by || undefined,
  reviewedAt: iso(r.reviewed_at),
  reviewNote: r.review_note || undefined,
});
exports.mapShift = mapShift;

exports.getShiftChanges = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM shift_change_requests WHERE username = $1 ORDER BY created_at DESC LIMIT 100',
      [req.user.username],
    );
    res.json(rows.map(mapShift));
  } catch (err) {
    console.error('Lỗi lấy yêu cầu đổi ca:', err);
    res.status(500).json({ message: 'Không thể tải yêu cầu đổi ca.' });
  }
};

exports.createShiftChange = async (req, res) => {
  const b = req.body || {};
  const currentShift = optStr(b.currentShift);
  const reason = optStr(b.reason);

  if (!currentShift || currentShift.length > 50) return bad(res, 'Ca hiện tại không hợp lệ.');
  if (!SHIFTS.includes(b.desiredShift)) return bad(res, 'Ca muốn đổi không hợp lệ.');
  // "Ca 1 (Sáng)" (dữ liệu cũ) được coi là cùng ca với "Ca 1"
  if (b.desiredShift === normalizeShift(currentShift)) return bad(res, 'Ca muốn đổi phải khác ca hiện tại.');
  if (!reason) return bad(res, 'Vui lòng nhập lý do đổi ca.');
  if (reason.length > 200) return bad(res, 'Lý do tối đa 200 ký tự.');

  try {
    const row = await withUserLock('shift', req.user.username, async (db) => {
      const pending = await db.query(
        'SELECT 1 FROM shift_change_requests WHERE username = $1 AND status = $2 LIMIT 1',
        [req.user.username, REQUEST_STATUS.PENDING],
      );
      if (pending.rows.length > 0) return null;
      const { rows } = await db.query(
        `INSERT INTO shift_change_requests (username, current_shift, desired_shift, reason)
         VALUES ($1,$2,$3,$4) RETURNING *`,
        [req.user.username, currentShift, b.desiredShift, reason],
      );
      return rows[0];
    });
    if (!row) return res.status(409).json({ message: 'Bạn đang có một yêu cầu đổi ca chờ duyệt.' });
    res.status(201).json(mapShift(row));
  } catch (err) {
    console.error('Lỗi tạo yêu cầu đổi ca:', err);
    res.status(500).json({ message: 'Không thể gửi yêu cầu đổi ca.' });
  }
};

// ---------------------------------------------------------------- Đặt cơm
exports.getMealOrders = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, to_char(meal_date, 'YYYY-MM-DD') AS date, shift, dish, created_at, served_at
         FROM meal_orders
        WHERE username = $1 AND meal_date >= ($2::date - INTERVAL '30 days')
        ORDER BY meal_date DESC`,
      [req.user.username, todayKey()],
    );
    res.json(rows.map((r) => ({
      id: String(r.id),
      items: [{ date: r.date, shift: r.shift, dish: r.dish, servedAt: iso(r.served_at) ?? null }],
      createdAt: new Date(r.created_at).toISOString(),
    })));
  } catch (err) {
    console.error('Lỗi lấy lịch sử đặt cơm:', err);
    res.status(500).json({ message: 'Không thể tải lịch sử đặt cơm.' });
  }
};

exports.createMealOrder = async (req, res) => {
  const items = (req.body || {}).items;
  if (!Array.isArray(items) || items.length === 0) return bad(res, 'Chưa có ngày nào để đặt cơm.');
  if (items.length > MAX_MEAL_DAYS) return bad(res, `Chỉ đặt tối đa ${MAX_MEAL_DAYS} ngày mỗi lần.`);

  const today = todayKey();
  const byDate = new Map(); // trùng ngày thì lấy mục cuối
  for (const it of items) {
    if (!it || !isDateKey(it.date)) return bad(res, 'Ngày đặt cơm không hợp lệ.');
    if (it.date < today) return bad(res, 'Không thể đặt cơm cho ngày đã qua.');
    if (dayDiff(today, it.date) > MAX_MEAL_AHEAD_DAYS) return bad(res, `Chỉ đặt trước tối đa ${MAX_MEAL_AHEAD_DAYS} ngày.`);
    if (!SHIFTS.includes(it.shift)) return bad(res, 'Ca ăn không hợp lệ.');
    if (!DISHES.includes(it.dish)) return bad(res, 'Món ăn không hợp lệ.');
    byDate.set(it.date, it);
  }
  const list = [...byDate.values()];

  try {
    // Hạn chót đặt cơm theo ca (Canteen cấu hình): quá hạn thì không nhận ngày đó
    const deadlines = await loadDeadlines();
    for (const it of list) {
      const d = checkDeadline(deadlines, it.date, it.shift);
      if (d.late) {
        return bad(res, `Đã quá hạn đặt cơm ${it.shift} ngày ${it.date.split('-').reverse().join('/')} (hạn chót ${d.deadlineTime} ngày ${d.deadlineDate.split('-').reverse().join('/')}).`);
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO meal_orders (username, meal_date, shift, dish)
       SELECT $1, t.d, t.s, t.x FROM unnest($2::date[], $3::text[], $4::text[]) AS t(d, s, x)
       ON CONFLICT (username, meal_date)
       DO UPDATE SET shift = EXCLUDED.shift, dish = EXCLUDED.dish, created_at = now()
         WHERE meal_orders.served_at IS NULL
       RETURNING id, to_char(meal_date, 'YYYY-MM-DD') AS date, shift, dish`,
      [req.user.username, list.map((i) => i.date), list.map((i) => i.shift), list.map((i) => i.dish)],
    );
    if (rows.length === 0) return res.status(409).json({ message: 'Các suất này đã được nhận, không thể sửa.' });
    res.status(201).json({
      id: String(rows[0].id),
      items: rows.map((r) => ({ date: r.date, shift: r.shift, dish: r.dish, servedAt: null })),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Lỗi đặt cơm:', err);
    res.status(500).json({ message: 'Không thể đặt cơm.' });
  }
};

// DELETE /api/v1/personal/meal-orders/:date — huỷ suất ăn trước hạn chót
exports.cancelMealOrder = async (req, res, next) => {
  const date = req.params.date;
  if (!isDateKey(date)) return bad(res, 'Ngày không hợp lệ.');
  try {
    const { rows } = await pool.query(
      'SELECT shift, served_at FROM meal_orders WHERE username = $1 AND meal_date = $2', [req.user.username, date]);
    if (!rows[0]) return res.status(404).json({ message: 'Không có suất ăn ngày này.' });
    if (rows[0].served_at) return res.status(409).json({ message: 'Suất ăn đã được nhận, không thể huỷ.' });
    const d = checkDeadline(await loadDeadlines(), date, rows[0].shift);
    if (date < todayKey() || d.late) return res.status(409).json({ message: `Đã quá hạn huỷ (hạn chót ${d.deadlineTime || ''}).` });
    await pool.query('DELETE FROM meal_orders WHERE username = $1 AND meal_date = $2 AND served_at IS NULL', [req.user.username, date]);
    res.json({ message: 'Đã huỷ suất ăn.' });
  } catch (err) { next(err); }
};

exports._test = { isDateKey, dayDiff, todayKey };
