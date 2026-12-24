// xppower_backend/hrmController.js
// HRM: thống kê, duyệt nghỉ phép / đổi ca, bảng chấm công theo ngày, chấm công bổ sung, báo cáo tháng.
const pool = require('./db');
const { logAudit } = require('./audit');
const { leaveCols, mapLeave, mapShift } = require('./personalController');
const { TZ, todayKey, isDateKey, isMonthKey, minutesOf, nowInTz } = require('./timeUtils');
const { REQUEST_STATUS, normalizeShift, UNASSIGNED_SHIFT } = require('./constants');

const LUNCH_BREAK_MINUTES = 60; // khớp AttendanceCalendar.tsx
const LATE_GRACE_MINUTES = 5;
const toInt = (v) => parseInt(v, 10) || 0;
const bad = (res, message) => res.status(400).json({ message });
const iso = (v) => (v ? new Date(v).toISOString() : null);

/** Giờ ca: { 'Ca 1': { start, end } } (phút trong ngày), lấy từ bảng canteen_deadlines */
async function loadShiftTimes(db = pool) {
  const { rows } = await db.query('SELECT shift_name, start_time, end_time FROM canteen_deadlines');
  const map = {};
  for (const r of rows) {
    const start = minutesOf(r.start_time);
    const end = minutesOf(r.end_time);
    if (start !== null && end !== null) map[r.shift_name] = { start, end };
  }
  return map;
}

/**
 * Một ngày chỉ có 1 lần quẹt: là quẹt VÀO (quên chấm ra) hay quẹt RA (quên chấm vào)?
 * So khoảng cách tới giờ bắt đầu / kết thúc ca; không rõ ca thì lấy mốc 12:00.
 */
function classifySinglePunch(minutes, shift, shiftTimes) {
  const t = shiftTimes[normalizeShift(shift)];
  if (!t) return minutes < 12 * 60 ? 'forgotOut' : 'forgotIn';
  const dist = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 1440 - d); };
  return dist(minutes, t.start) <= dist(minutes, t.end) ? 'forgotOut' : 'forgotIn';
}

// ---------------------------------------------------------------- Thống kê HRM
// GET /api/v1/hrm/stats
exports.getStats = async (req, res, next) => {
  try {
    const [total, dept, shift, singles, shiftTimes, pending] = await Promise.all([
      pool.query('SELECT COUNT(*) AS count FROM staff'),
      pool.query(`SELECT COALESCE(NULLIF(department, ''), 'Chưa phân loại') AS name, COUNT(*) AS count FROM staff GROUP BY 1 ORDER BY 2 DESC`),
      pool.query(`SELECT COALESCE(NULLIF(shift, ''), '${UNASSIGNED_SHIFT}') AS shift, COUNT(*) AS count FROM staff GROUP BY 1 ORDER BY 2 DESC`),
      // Các ngày chỉ có 1 lần quẹt trong tháng này (trừ hôm nay vì có thể chưa về)
      pool.query(
        `SELECT a.username, to_char(MIN(a.punched_at AT TIME ZONE $1), 'HH24:MI') AS first, s.shift
           FROM attendance_logs a LEFT JOIN staff s ON s.staff_code = a.username
          WHERE (a.punched_at AT TIME ZONE $1) >= date_trunc('month', now() AT TIME ZONE $1)
            AND (a.punched_at AT TIME ZONE $1)::date < (now() AT TIME ZONE $1)::date
          GROUP BY a.username, (a.punched_at AT TIME ZONE $1)::date, s.shift
         HAVING COUNT(*) = 1`,
        [TZ],
      ),
      loadShiftTimes(),
      pool.query(`SELECT
          (SELECT COUNT(*) FROM leave_requests WHERE status = $1) AS leave,
          (SELECT COUNT(*) FROM shift_change_requests WHERE status = $1) AS shift`, [REQUEST_STATUS.PENDING]),
    ]);
    let forgotCheckIn = 0;
    let forgotCheckOut = 0;
    for (const r of singles.rows) {
      // giờ dạng chuỗi 'HH:MI' theo APP_TZ (không dùng Date để khỏi phụ thuộc múi giờ của máy chạy Node)
      const kind = classifySinglePunch(minutesOf(r.first), r.shift, shiftTimes);
      if (kind === 'forgotIn') forgotCheckIn++; else forgotCheckOut++;
    }
    res.json({
      totalStaff: toInt(total.rows[0].count),
      forgotCheckIn,
      forgotCheckOut,
      pendingLeave: toInt(pending.rows[0].leave),
      pendingShiftChanges: toInt(pending.rows[0].shift),
      departmentDistribution: dept.rows.map((r) => ({ name: r.name, count: toInt(r.count) })),
      shiftDistribution: shift.rows.map((r) => ({ shift: r.shift, count: toInt(r.count) })),
    });
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Nghỉ phép
const STATUSES = Object.values(REQUEST_STATUS);

/** Lọc chung cho danh sách đơn: ?status=&q= */
function requestFilters(query, alias) {
  const where = [];
  const values = [];
  if (STATUSES.includes(query.status)) { values.push(query.status); where.push(`${alias}.status = $${values.length}`); }
  if (typeof query.q === 'string' && query.q.trim()) {
    values.push(`%${query.q.trim().slice(0, 100)}%`);
    const p = `$${values.length}`;
    where.push(`(${alias}.username ILIKE ${p} OR u.full_name ILIKE ${p} OR s.full_name ILIKE ${p} OR s.department ILIKE ${p})`);
  }
  return { where: where.length ? `WHERE ${where.join(' AND ')}` : '', values };
}

const personCols = `COALESCE(s.full_name, u.full_name, x.username) AS full_name,
  COALESCE(NULLIF(s.department, ''), u.department) AS department, s.position`;

// GET /api/v1/hrm/leave-requests?status=&q=
exports.listLeaveRequests = async (req, res, next) => {
  const { where, values } = requestFilters(req.query, 'x');
  try {
    const { rows } = await pool.query(
      `SELECT x.username, ${leaveCols('x')}, ${personCols}
         FROM leave_requests x
         LEFT JOIN users u ON u.username = x.username
         LEFT JOIN staff s ON s.staff_code = x.username
         ${where}
        ORDER BY (x.status = '${REQUEST_STATUS.PENDING}') DESC, x.created_at DESC
        LIMIT 500`,
      values,
    );
    res.json(rows.map((r) => ({ ...mapLeave(r), username: r.username, fullName: r.full_name, department: r.department || '-' })));
  } catch (err) { next(err); }
};

/** Duyệt / từ chối: chỉ đơn đang "Chờ duyệt". */
function reviewHandler({ table, entity, label, onApprove }) {
  return async (req, res, next) => {
    const { id } = req.params;
    const { status, note } = req.body || {};
    if (!/^\d+$/.test(id)) return bad(res, 'ID không hợp lệ.');
    if (![REQUEST_STATUS.APPROVED, REQUEST_STATUS.REJECTED].includes(status)) return bad(res, 'Trạng thái duyệt không hợp lệ.');
    const reviewNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 300) : null;
    if (status === REQUEST_STATUS.REJECTED && !reviewNote) return bad(res, 'Vui lòng nhập lý do từ chối.');

    try {
      const row = await pool.withTransaction(async (db) => {
        const { rows } = await db.query(
          `UPDATE ${table} SET status = $1, reviewed_by = $2, reviewed_at = now(), review_note = $3
            WHERE id = $4 AND status = $5 RETURNING *`,
          [status, req.user.username, reviewNote, id, REQUEST_STATUS.PENDING],
        );
        if (!rows[0]) return null;
        if (status === REQUEST_STATUS.APPROVED && onApprove) await onApprove(db, rows[0]);
        await logAudit(db, req, {
          action: status === REQUEST_STATUS.APPROVED ? 'approve' : 'reject', entity, entityId: id,
          summary: `${status} ${label} #${id} của ${rows[0].username}${reviewNote ? `: ${reviewNote}` : ''}`,
        });
        return rows[0];
      });
      if (!row) return res.status(409).json({ message: 'Đơn không tồn tại hoặc đã được xử lý.' });
      res.json({ message: `Đã ${status === REQUEST_STATUS.APPROVED ? 'duyệt' : 'từ chối'} ${label}.`, id: String(row.id), status: row.status });
    } catch (err) { next(err); }
  };
}

exports.reviewLeaveRequest = reviewHandler({ table: 'leave_requests', entity: 'leave', label: 'đơn nghỉ phép' });

// ---------------------------------------------------------------- Đổi ca
// GET /api/v1/hrm/shift-changes?status=&q=
exports.listShiftChanges = async (req, res, next) => {
  const { where, values } = requestFilters(req.query, 'x');
  try {
    const { rows } = await pool.query(
      `SELECT x.*, ${personCols}, s.shift AS staff_shift
         FROM shift_change_requests x
         LEFT JOIN users u ON u.username = x.username
         LEFT JOIN staff s ON s.staff_code = x.username
         ${where}
        ORDER BY (x.status = '${REQUEST_STATUS.PENDING}') DESC, x.created_at DESC
        LIMIT 500`,
      values,
    );
    res.json(rows.map((r) => ({
      ...mapShift(r), username: r.username, fullName: r.full_name, department: r.department || '-', staffShift: r.staff_shift || null,
    })));
  } catch (err) { next(err); }
};

// Duyệt đổi ca => cập nhật luôn ca làm trong bảng staff
exports.reviewShiftChange = reviewHandler({
  table: 'shift_change_requests', entity: 'shift', label: 'yêu cầu đổi ca',
  onApprove: (db, row) => db.query('UPDATE staff SET shift = $1 WHERE staff_code = $2', [row.desired_shift, row.username]),
});

// GET /api/v1/hrm/pending-counts — số đơn chờ duyệt (badge)
exports.pendingCounts = async (req, res, next) => {
  try {
    const { rows: [r] } = await pool.query(`SELECT
        (SELECT COUNT(*) FROM leave_requests WHERE status = $1) AS leave,
        (SELECT COUNT(*) FROM shift_change_requests WHERE status = $1) AS shift`, [REQUEST_STATUS.PENDING]);
    res.json({ leave: toInt(r.leave), shift: toInt(r.shift) });
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Chấm công
/** Danh sách người cần chấm công = bảng staff + tài khoản users chưa có trong staff */
const ROSTER_CTE = `roster AS (
    SELECT s.staff_code AS code, s.full_name, NULLIF(s.department, '') AS department, s.shift FROM staff s
    UNION ALL
    SELECT u.username, u.full_name, u.department, NULL FROM users u
     WHERE NOT EXISTS (SELECT 1 FROM staff s2 WHERE s2.staff_code = u.username)
  )`;

// GET /api/v1/hrm/attendance?date=YYYY-MM-DD
exports.attendanceByDate = async (req, res, next) => {
  const date = req.query.date || todayKey();
  if (!isDateKey(date)) return bad(res, 'Ngày không hợp lệ.');
  try {
    const [{ rows }, shiftTimes] = await Promise.all([
      pool.query(
        `WITH ${ROSTER_CTE},
         day AS (
           SELECT username, COUNT(*)::int AS n,
                  to_char(MIN(punched_at AT TIME ZONE $1), 'HH24:MI') AS first,
                  to_char(MAX(punched_at AT TIME ZONE $1), 'HH24:MI') AS last,
                  bool_or(method <> 'passkey') AS manual
             FROM attendance_logs WHERE (punched_at AT TIME ZONE $1)::date = $2::date GROUP BY username
         ),
         lv AS (
           SELECT DISTINCT ON (username) username, leave_type, duration FROM leave_requests
            WHERE status = $3 AND $2::date BETWEEN from_date AND to_date ORDER BY username, id DESC
         )
         SELECT r.*, d.n, d.first, d.last, d.manual, lv.leave_type, lv.duration
           FROM roster r LEFT JOIN day d ON d.username = r.code LEFT JOIN lv ON lv.username = r.code
          ORDER BY r.department NULLS LAST, r.code`,
        [TZ, date, REQUEST_STATUS.APPROVED],
      ),
      loadShiftTimes(),
    ]);
    const today = todayKey();
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
    const items = rows.map((r) => {
      let status;
      if (r.n >= 2) status = 'Đủ công';
      else if (r.n === 1) {
        status = date === today ? 'Đang làm'
          : classifySinglePunch(minutesOf(r.first), r.shift, shiftTimes) === 'forgotOut' ? 'Thiếu giờ ra' : 'Thiếu giờ vào';
      } else if (r.leave_type) status = 'Nghỉ phép';
      else if (dow === 0 || dow === 6) status = 'Cuối tuần';
      else status = date > today ? 'Chưa đến ngày' : 'Chưa chấm công';
      const t = shiftTimes[normalizeShift(r.shift)];
      const late = !!(r.n && t && minutesOf(r.first) > t.start + LATE_GRACE_MINUTES && minutesOf(r.first) < t.end);
      return {
        username: r.code,
        fullName: r.full_name,
        department: r.department || '-',
        shift: r.shift || '-',
        checkIn: r.n ? r.first : null,
        checkOut: r.n > 1 ? r.last : null,
        punches: r.n || 0,
        manual: !!r.manual,
        leave: r.leave_type ? `${r.leave_type} · ${r.duration}` : null,
        late,
        status,
      };
    });
    res.json({ date, items });
  } catch (err) { next(err); }
};

// GET /api/v1/hrm/attendance/logs?username=&date=
exports.attendanceLogs = async (req, res, next) => {
  const { username, date } = req.query;
  if (typeof username !== 'string' || !username || !isDateKey(date)) return bad(res, 'Thiếu username hoặc ngày.');
  try {
    const { rows } = await pool.query(
      `SELECT id, method, note, created_by, ip, to_char(punched_at AT TIME ZONE $1, 'HH24:MI:SS') AS time
         FROM attendance_logs WHERE username = $2 AND (punched_at AT TIME ZONE $1)::date = $3::date ORDER BY punched_at`,
      [TZ, username, date],
    );
    res.json(rows.map((r) => ({ id: String(r.id), time: r.time, method: r.method, note: r.note, createdBy: r.created_by, ip: r.ip })));
  } catch (err) { next(err); }
};

// POST /api/v1/hrm/attendance/manual { username, date, time, note } — chấm công bổ sung khi quên chấm
exports.addManualPunch = async (req, res, next) => {
  const { username, date, time, note } = req.body || {};
  const reason = typeof note === 'string' ? note.trim() : '';
  if (typeof username !== 'string' || !username.trim()) return bad(res, 'Thiếu mã nhân viên.');
  if (!isDateKey(date)) return bad(res, 'Ngày không hợp lệ.');
  if (minutesOf(time) === null) return bad(res, 'Giờ không hợp lệ (HH:MM).');
  if (!reason) return bad(res, 'Vui lòng nhập lý do chấm công bổ sung.');
  if (reason.length > 200) return bad(res, 'Lý do tối đa 200 ký tự.');
  const now = nowInTz();
  if (date > now.date || (date === now.date && minutesOf(time) > now.minutes)) return bad(res, 'Không thể chấm công cho thời điểm trong tương lai.');

  try {
    const user = await pool.query('SELECT username FROM users WHERE username = $1', [username.trim()]);
    if (!user.rows[0]) return res.status(404).json({ message: 'Nhân viên này chưa có tài khoản đăng nhập nên chưa thể chấm công.' });
    const { rows: [r] } = await pool.query(
      `INSERT INTO attendance_logs (username, punched_at, method, note, created_by, ip)
       VALUES ($1, ($2::date + $3::time) AT TIME ZONE $4, 'manual', $5, $6, $7) RETURNING id`,
      [user.rows[0].username, date, time, TZ, reason, req.user.username, req.ip],
    );
    logAudit(pool, req, {
      action: 'manual_punch', entity: 'attendance', entityId: user.rows[0].username,
      summary: `Chấm công bổ sung cho ${user.rows[0].username} lúc ${time} ngày ${date}: ${reason}`,
    });
    res.status(201).json({ id: String(r.id), message: 'Đã thêm giờ chấm công bổ sung.' });
  } catch (err) { next(err); }
};

// DELETE /api/v1/hrm/attendance/logs/:id — chỉ xoá được bản ghi chấm công bổ sung (manual)
exports.removeManualPunch = async (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return bad(res, 'ID không hợp lệ.');
  try {
    const { rows } = await pool.query(
      `DELETE FROM attendance_logs WHERE id = $1 AND method = 'manual'
       RETURNING username, to_char(punched_at AT TIME ZONE $2, 'YYYY-MM-DD HH24:MI') AS at`,
      [req.params.id, TZ],
    );
    if (!rows[0]) return res.status(404).json({ message: 'Chỉ xoá được giờ chấm công bổ sung.' });
    logAudit(pool, req, { action: 'delete', entity: 'attendance', entityId: rows[0].username, summary: `Xoá giờ chấm công bổ sung ${rows[0].at} của ${rows[0].username}` });
    res.json({ message: 'Đã xoá.' });
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Báo cáo tháng
// GET /api/v1/hrm/reports/attendance?month=YYYY-MM
exports.attendanceReport = async (req, res, next) => {
  const month = String(req.query.month || todayKey().slice(0, 7));
  if (!isMonthKey(month)) return bad(res, 'Tháng không hợp lệ (YYYY-MM).');
  try {
    const [{ rows }, leaves, shiftTimes] = await Promise.all([
      pool.query(
        `WITH ${ROSTER_CTE},
         days AS (
           SELECT username, (punched_at AT TIME ZONE $1)::date AS day, COUNT(*)::int AS n,
                  MIN(punched_at AT TIME ZONE $1) AS first, MAX(punched_at AT TIME ZONE $1) AS last
             FROM attendance_logs
            WHERE (punched_at AT TIME ZONE $1) >= $2::date AND (punched_at AT TIME ZONE $1) < ($2::date + INTERVAL '1 month')
            GROUP BY 1, 2
         )
         SELECT r.code, r.full_name, r.department, r.shift,
                COALESCE(json_agg(json_build_object(
                  'day', to_char(d.day, 'YYYY-MM-DD'), 'n', d.n,
                  'first', to_char(d.first, 'HH24:MI'), 'last', to_char(d.last, 'HH24:MI'))
                ) FILTER (WHERE d.day IS NOT NULL), '[]') AS days
           FROM roster r LEFT JOIN days d ON d.username = r.code
          GROUP BY r.code, r.full_name, r.department, r.shift
          ORDER BY r.department NULLS LAST, r.code`,
        [TZ, `${month}-01`],
      ),
      pool.query(
        `SELECT l.username,
                SUM(CASE WHEN l.duration = 'Cả ngày' THEN 1 ELSE 0.5 END)::float AS days
           FROM leave_requests l,
                generate_series(GREATEST(l.from_date, $1::date), LEAST(l.to_date, ($1::date + INTERVAL '1 month - 1 day')::date), INTERVAL '1 day') g
          WHERE l.status = $2 AND l.from_date < ($1::date + INTERVAL '1 month') AND l.to_date >= $1::date
          GROUP BY l.username`,
        [`${month}-01`, REQUEST_STATUS.APPROVED],
      ),
      loadShiftTimes(),
    ]);
    const leaveBy = new Map(leaves.rows.map((r) => [r.username, r.days]));
    const today = todayKey();
    const items = rows.map((r) => {
      let workDays = 0; let missing = 0; let minutes = 0; let late = 0;
      const t = shiftTimes[normalizeShift(r.shift)];
      for (const d of r.days) {
        if (d.n >= 2) {
          workDays++;
          const span = minutesOf(d.last) - minutesOf(d.first);
          if (span > 0) minutes += Math.max(0, span - LUNCH_BREAK_MINUTES);
        } else if (d.day < today) missing++;
        if (t && minutesOf(d.first) > t.start + LATE_GRACE_MINUTES && minutesOf(d.first) < t.end) late++;
      }
      return {
        username: r.code, fullName: r.full_name, department: r.department || '-', shift: r.shift || '-',
        workDays, missingPunchDays: missing, lateDays: late, leaveDays: leaveBy.get(r.code) || 0,
        totalMinutes: minutes,
      };
    });
    res.json({ month, items });
  } catch (err) { next(err); }
};

exports._test = { classifySinglePunch };
exports.iso = iso;
