// xppower_backend/canteenController.js
// Canteen: ca + hạn chót đặt cơm, danh mục món, menu theo ngày/ca, cơm khách, báo cáo, quét QR nhận cơm.
const pool = require('./db');
const { logAudit } = require('./audit');
const { TZ, todayKey, isDateKey, minutesOf, addDays, mondayOf } = require('./timeUtils');
const { SHIFTS, DISHES, DISH_CATEGORIES } = require('./constants');

const bad = (res, message) => res.status(400).json({ message });
const isId = (v) => /^\d+$/.test(String(v));
const optStr = (v, max) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s ? s.slice(0, max) : null;
};
const CATEGORY_KEYS = DISH_CATEGORIES.map((c) => c.key);
const MENU_FIELDS = [
  ['mainDish', 'main_dish'], ['subDish1', 'sub_dish_1'], ['subDish2', 'sub_dish_2'],
  ['veggieDish', 'veggie_dish'], ['soupDish', 'soup_dish'], ['dessert', 'dessert'],
];

// ---------------------------------------------------------------- Cấu hình ca & hạn chót
const mapDeadline = (r) => ({
  shift: r.shift_name, startTime: r.start_time, endTime: r.end_time, deadlineHours: Number(r.deadline_hours) || 0,
});

// GET /api/v1/canteen/config — mọi người đăng nhập đều xem được (Trang cá nhân cần hạn chót)
exports.getConfig = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM canteen_deadlines');
    const order = (s) => (SHIFTS.indexOf(s) === -1 ? 99 : SHIFTS.indexOf(s));
    res.json({
      shifts: rows.map(mapDeadline).sort((a, b) => order(a.shift) - order(b.shift)),
      dishTypes: DISHES,
      categories: DISH_CATEGORIES,
    });
  } catch (err) { next(err); }
};

// PUT /api/v1/canteen/deadlines/:shift { deadlineHours, startTime?, endTime? }
exports.updateDeadline = async (req, res, next) => {
  const shift = req.params.shift;
  const { deadlineHours, startTime, endTime } = req.body || {};
  const hours = Number(deadlineHours);
  if (!SHIFTS.includes(shift)) return bad(res, 'Ca không hợp lệ.');
  if (!Number.isInteger(hours) || hours < 0 || hours > 72) return bad(res, 'Hạn chót phải từ 0 đến 72 giờ.');
  if (startTime !== undefined && minutesOf(startTime) === null) return bad(res, 'Giờ bắt đầu ca không hợp lệ (HH:MM).');
  if (endTime !== undefined && minutesOf(endTime) === null) return bad(res, 'Giờ kết thúc ca không hợp lệ (HH:MM).');
  try {
    const { rows } = await pool.query(
      `INSERT INTO canteen_deadlines (shift_name, start_time, end_time, deadline_hours) VALUES ($1, $2, $3, $4)
       ON CONFLICT (shift_name) DO UPDATE SET deadline_hours = EXCLUDED.deadline_hours,
         start_time = COALESCE($2, canteen_deadlines.start_time), end_time = COALESCE($3, canteen_deadlines.end_time)
       RETURNING *`,
      [shift, startTime ?? null, endTime ?? null, hours],
    );
    logAudit(pool, req, { action: 'update', entity: 'canteen', entityId: shift, summary: `Hạn chót đặt cơm ${shift}: ${hours} giờ trước ca` });
    res.json(mapDeadline(rows[0]));
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Danh mục món
const mapDish = (r) => ({ id: String(r.id), name: r.dish_name, categories: r.categories || [], status: r.status || 'ACTIVE' });

exports.listDishes = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM canteen_dishes ORDER BY status, lower(dish_name)');
    res.json(rows.map(mapDish));
  } catch (err) { next(err); }
};

exports.createDish = async (req, res, next) => {
  const name = optStr(req.body?.name, 150);
  const categories = Array.isArray(req.body?.categories) ? [...new Set(req.body.categories.filter((c) => CATEGORY_KEYS.includes(c)))] : [];
  if (!name) return bad(res, 'Vui lòng nhập tên món.');
  if (categories.length === 0) return bad(res, 'Chọn ít nhất 1 nhóm món.');
  try {
    const dup = await pool.query('SELECT 1 FROM canteen_dishes WHERE lower(dish_name) = lower($1)', [name]);
    if (dup.rows[0]) return res.status(409).json({ message: 'Món này đã có trong danh mục.' });
    const { rows } = await pool.query(
      'INSERT INTO canteen_dishes (dish_name, categories) VALUES ($1, $2) RETURNING *', [name, categories]);
    logAudit(pool, req, { action: 'create', entity: 'canteen', entityId: rows[0].id, summary: `Thêm món "${name}"` });
    res.status(201).json(mapDish(rows[0]));
  } catch (err) { next(err); }
};

exports.updateDish = async (req, res, next) => {
  if (!isId(req.params.id)) return bad(res, 'ID không hợp lệ.');
  const { status, categories, name } = req.body || {};
  if (status !== undefined && !['ACTIVE', 'INACTIVE'].includes(status)) return bad(res, 'Trạng thái không hợp lệ.');
  const cats = Array.isArray(categories) ? [...new Set(categories.filter((c) => CATEGORY_KEYS.includes(c)))] : null;
  if (cats && cats.length === 0) return bad(res, 'Chọn ít nhất 1 nhóm món.');
  try {
    const { rows } = await pool.query(
      `UPDATE canteen_dishes SET status = COALESCE($1, status), categories = COALESCE($2, categories),
         dish_name = COALESCE($3, dish_name) WHERE id = $4 RETURNING *`,
      [status ?? null, cats, optStr(name, 150), req.params.id],
    );
    if (!rows[0]) return res.status(404).json({ message: 'Không tìm thấy món.' });
    res.json(mapDish(rows[0]));
  } catch (err) { next(err); }
};

exports.deleteDish = async (req, res, next) => {
  if (!isId(req.params.id)) return bad(res, 'ID không hợp lệ.');
  try {
    const { rows } = await pool.query('DELETE FROM canteen_dishes WHERE id = $1 RETURNING dish_name', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ message: 'Không tìm thấy món.' });
    logAudit(pool, req, { action: 'delete', entity: 'canteen', entityId: req.params.id, summary: `Xoá món "${rows[0].dish_name}"` });
    res.json({ message: 'Đã xoá món.' });
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Menu theo ngày + ca
const mapMenu = (r) => {
  const m = { id: String(r.id), date: r.menu_date, shift: r.shift_name, note: r.note || '' };
  for (const [key, col] of MENU_FIELDS) m[key] = r[col] || '';
  return m;
};

// GET /api/v1/canteen/menus?from=YYYY-MM-DD&to=YYYY-MM-DD&shift=  (mặc định: tuần hiện tại)
exports.listMenus = async (req, res, next) => {
  const from = isDateKey(req.query.from) ? req.query.from : mondayOf(todayKey());
  const to = isDateKey(req.query.to) ? req.query.to : addDays(from, 6);
  if (to < from || (Date.parse(to) - Date.parse(from)) / 86400000 > 62) return bad(res, 'Khoảng ngày không hợp lệ (tối đa 62 ngày).');
  const shift = SHIFTS.includes(req.query.shift) ? req.query.shift : null;
  try {
    const { rows } = await pool.query(
      `SELECT * FROM canteen_menus WHERE menu_date BETWEEN $1 AND $2 AND ($3::text IS NULL OR shift_name = $3)
        ORDER BY menu_date, shift_name`,
      [from, to, shift],
    );
    res.json({ from, to, items: rows.map(mapMenu) });
  } catch (err) { next(err); }
};

// PUT /api/v1/canteen/menus { date, shift, mainDish, subDish1, subDish2, veggieDish, soupDish, dessert, note }
exports.saveMenu = async (req, res, next) => {
  const b = req.body || {};
  if (!isDateKey(b.date)) return bad(res, 'Ngày không hợp lệ.');
  if (!SHIFTS.includes(b.shift)) return bad(res, 'Ca không hợp lệ.');
  const values = MENU_FIELDS.map(([key]) => optStr(b[key], 150));
  const note = optStr(b.note, 500);
  try {
    if (values.every((v) => !v) && !note) {
      await pool.query('DELETE FROM canteen_menus WHERE menu_date = $1 AND shift_name = $2', [b.date, b.shift]);
      return res.json({ message: 'Đã xoá menu (không có món nào).', deleted: true });
    }
    const cols = MENU_FIELDS.map(([, c]) => c);
    const { rows } = await pool.query(
      `INSERT INTO canteen_menus (menu_date, shift_name, ${cols.join(', ')}, note, updated_by, updated_at)
       VALUES ($1, $2, ${cols.map((_, i) => `$${i + 3}`).join(', ')}, $9, $10, now())
       ON CONFLICT (menu_date, shift_name) DO UPDATE SET ${cols.map((c) => `${c} = EXCLUDED.${c}`).join(', ')},
         note = EXCLUDED.note, updated_by = EXCLUDED.updated_by, updated_at = now()
       RETURNING *`,
      [b.date, b.shift, ...values, note, req.user.username],
    );
    logAudit(pool, req, { action: 'update', entity: 'canteen', entityId: `${b.date} ${b.shift}`, summary: `Lưu menu ${b.shift} ngày ${b.date}` });
    res.json(mapMenu(rows[0]));
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Cơm khách
const mapGuest = (r) => ({
  id: String(r.id), date: r.booking_date, shift: r.shift_name, dishType: r.dish_type,
  guestName: r.guest_name || '', company: r.company || '', quantity: Number(r.quantity) || 1,
  createdBy: r.created_by || null,
});

// GET /api/v1/canteen/guests?date=
exports.listGuests = async (req, res, next) => {
  const date = isDateKey(req.query.date) ? req.query.date : todayKey();
  try {
    const { rows } = await pool.query('SELECT * FROM canteen_guest_bookings WHERE booking_date = $1 ORDER BY shift_name, id', [date]);
    res.json(rows.map(mapGuest));
  } catch (err) { next(err); }
};

// POST /api/v1/canteen/guests { date, shift, dishType, guestName?, company?, quantity? }
exports.createGuest = async (req, res, next) => {
  const b = req.body || {};
  const quantity = b.quantity === undefined ? 1 : Number(b.quantity);
  if (!isDateKey(b.date)) return bad(res, 'Ngày không hợp lệ.');
  if (b.date < todayKey()) return bad(res, 'Không thể đăng ký cho ngày đã qua.');
  if (!SHIFTS.includes(b.shift)) return bad(res, 'Ca không hợp lệ.');
  if (!DISHES.includes(b.dishType)) return bad(res, 'Loại món không hợp lệ.');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 200) return bad(res, 'Số suất phải từ 1 đến 200.');
  try {
    const { rows } = await pool.query(
      `INSERT INTO canteen_guest_bookings (booking_date, shift_name, dish_type, guest_name, company, quantity, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [b.date, b.shift, b.dishType, optStr(b.guestName, 150), optStr(b.company, 150), quantity, req.user.username],
    );
    logAudit(pool, req, {
      action: 'create', entity: 'canteen', entityId: rows[0].id,
      summary: `Đăng ký ${quantity} suất khách ${b.shift} ngày ${b.date}${b.company ? ` (${optStr(b.company, 150)})` : ''}`,
    });
    res.status(201).json(mapGuest(rows[0]));
  } catch (err) { next(err); }
};

exports.deleteGuest = async (req, res, next) => {
  if (!isId(req.params.id)) return bad(res, 'ID không hợp lệ.');
  try {
    const { rowCount } = await pool.query('DELETE FROM canteen_guest_bookings WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ message: 'Không tìm thấy đăng ký.' });
    res.json({ message: 'Đã huỷ đăng ký cơm khách.' });
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Báo cáo
// GET /api/v1/canteen/report?type=week|month|day&date=YYYY-MM-DD
exports.report = async (req, res, next) => {
  const type = ['week', 'month', 'day'].includes(req.query.type) ? req.query.type : 'week';
  const date = isDateKey(req.query.date) ? req.query.date : todayKey();
  let from; let to;
  if (type === 'day') { from = date; to = date; } else if (type === 'week') { from = mondayOf(date); to = addDays(from, 6); } else {
    from = `${date.slice(0, 7)}-01`;
    const d = new Date(`${from}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0);
    to = d.toISOString().slice(0, 10);
  }
  try {
    const [orders, guests] = await Promise.all([
      pool.query(
        `SELECT to_char(m.meal_date, 'YYYY-MM-DD') AS date, m.shift, m.dish, m.username,
                COALESCE(s.full_name, u.full_name, m.username) AS full_name,
                COALESCE(NULLIF(s.department, ''), u.department, '-') AS department,
                to_char(m.served_at AT TIME ZONE $3, 'HH24:MI') AS served_time
           FROM meal_orders m
           LEFT JOIN users u ON u.username = m.username
           LEFT JOIN staff s ON s.staff_code = m.username
          WHERE m.meal_date BETWEEN $1 AND $2
          ORDER BY m.meal_date, m.shift, department, m.username`,
        [from, to, TZ],
      ),
      pool.query(
        `SELECT booking_date AS date, shift_name AS shift, dish_type AS dish, SUM(quantity)::int AS qty
           FROM canteen_guest_bookings WHERE booking_date BETWEEN $1 AND $2 GROUP BY 1, 2, 3`,
        [from, to],
      ),
    ]);
    const key = (d, s, x) => `${d}|${s}|${x}`;
    const summary = new Map();
    const bump = (d, s, x, field, n) => {
      const k = key(d, s, x);
      const e = summary.get(k) || { date: d, shift: s, dish: x, employees: 0, guests: 0, served: 0 };
      e[field] += n;
      summary.set(k, e);
    };
    for (const o of orders.rows) {
      bump(o.date, o.shift, o.dish, 'employees', 1);
      if (o.served_time) bump(o.date, o.shift, o.dish, 'served', 1);
    }
    for (const g of guests.rows) bump(g.date, g.shift, g.dish, 'guests', g.qty);
    const rows = [...summary.values()].sort((a, b) => (a.date + a.shift).localeCompare(b.date + b.shift));
    res.json({
      type, from, to,
      totals: {
        employees: orders.rows.length,
        guests: guests.rows.reduce((s, g) => s + g.qty, 0),
        served: orders.rows.filter((o) => o.served_time).length,
      },
      summary: rows,
      details: orders.rows.map((o) => ({
        date: o.date, shift: o.shift, dish: o.dish, username: o.username, fullName: o.full_name,
        department: o.department, servedTime: o.served_time,
      })),
    });
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Quét QR nhận cơm
// Mã QR cá nhân (Trang cá nhân) chứa username. Máy quét QR gõ mã như bàn phím rồi Enter.
async function findOrder(code, date) {
  const { rows } = await pool.query(
    `SELECT m.id, m.username, m.shift, m.dish, to_char(m.served_at AT TIME ZONE $3, 'HH24:MI') AS served_time, m.served_by,
            COALESCE(s.full_name, u.full_name, m.username) AS full_name,
            COALESCE(NULLIF(s.department, ''), u.department, '-') AS department
       FROM meal_orders m
       LEFT JOIN users u ON u.username = m.username
       LEFT JOIN staff s ON s.staff_code = m.username
      WHERE lower(m.username) = lower($1) AND m.meal_date = $2`,
    [code, date, TZ],
  );
  return rows[0] || null;
}

const mapOrder = (o, date) => ({
  id: String(o.id), date, username: o.username, fullName: o.full_name, department: o.department,
  shift: o.shift, dish: o.dish, servedTime: o.served_time, servedBy: o.served_by,
});

// GET /api/v1/canteen/orders/lookup?code=&date=
exports.lookupOrder = async (req, res, next) => {
  const code = optStr(req.query.code, 50);
  const date = isDateKey(req.query.date) ? req.query.date : todayKey();
  if (!code) return bad(res, 'Thiếu mã nhân viên.');
  try {
    const o = await findOrder(code, date);
    if (!o) return res.status(404).json({ message: `${code} không đặt cơm ngày ${date.split('-').reverse().join('/')}.` });
    res.json(mapOrder(o, date));
  } catch (err) { next(err); }
};

// POST /api/v1/canteen/orders/serve { code, date? } — xác nhận đã phát cơm (chống nhận 2 lần)
exports.serveOrder = async (req, res, next) => {
  const code = optStr(req.body?.code, 50);
  const date = isDateKey(req.body?.date) ? req.body.date : todayKey();
  if (!code) return bad(res, 'Thiếu mã nhân viên.');
  try {
    const o = await findOrder(code, date);
    if (!o) return res.status(404).json({ message: `${code} không đặt cơm ngày ${date.split('-').reverse().join('/')}.` });
    if (o.served_time) return res.status(409).json({ message: `${o.full_name} đã nhận cơm lúc ${o.served_time}.`, order: mapOrder(o, date) });
    await pool.query('UPDATE meal_orders SET served_at = now(), served_by = $1 WHERE id = $2 AND served_at IS NULL', [req.user.username, o.id]);
    const updated = await findOrder(code, date);
    res.json({ message: `Đã phát cơm cho ${o.full_name} (${o.shift} · ${o.dish}).`, order: mapOrder(updated, date) });
  } catch (err) { next(err); }
};
