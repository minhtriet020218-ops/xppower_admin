// xppower_backend/audit.js
// Nhật ký hệ thống (audit log): ai làm gì, lúc nào, trên đối tượng nào.
// Dùng cho "Lịch sử hệ thống" (Cài đặt) và nút "History" của từng tài sản.
const pool = require('./db');

/**
 * Ghi 1 dòng nhật ký. db có thể là pool hoặc client trong transaction (để ghi cùng giao dịch).
 * Lỗi ghi nhật ký KHÔNG làm hỏng thao tác chính khi không nằm trong transaction.
 */
async function logAudit(db, req, { action, entity, entityId = null, summary = null, details = null }) {
  const sql = `INSERT INTO audit_logs (actor, action, entity, entity_id, summary, details, ip)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`;
  const params = [
    req?.user?.username || 'system', action, entity,
    entityId == null ? null : String(entityId), summary,
    details == null ? null : JSON.stringify(details), req?.ip || null,
  ];
  if (db !== pool) return db.query(sql, params); // trong transaction: lỗi phải rollback cùng
  return pool.query(sql, params).catch((err) => console.error('⚠️  Không ghi được audit log:', err.message));
}

/** So sánh 2 bản ghi (object camelCase) -> { field: [cũ, mới] } chỉ với trường thay đổi. */
function diff(before, after, keys) {
  const out = {};
  for (const k of keys) {
    const a = before?.[k] ?? null;
    const b = after?.[k] ?? null;
    if (String(a ?? '') !== String(b ?? '')) out[k] = [a, b];
  }
  return out;
}

const ENTITIES = ['asset', 'user', 'staff', 'leave', 'shift', 'attendance', 'canteen', 'auth'];

// GET /api/v1/audit-logs?entity=&action=&actor=&entityId=&q=&limit=&offset=  (ADMIN)
async function listAuditLogs(req, res, next) {
  const q = req.query;
  const where = [];
  const values = [];
  // "?" trong câu điều kiện được thay bằng tham số $n (mọi "?" dùng chung 1 giá trị)
  const add = (sql, v) => { values.push(v); where.push(sql.replaceAll('?', `$${values.length}`)); };
  if (q.entity && ENTITIES.includes(q.entity)) add('entity = ?', q.entity);
  if (typeof q.action === 'string' && q.action) add('action = ?', q.action.slice(0, 40));
  if (typeof q.actor === 'string' && q.actor) add('lower(actor) = lower(?)', q.actor.slice(0, 50));
  if (typeof q.entityId === 'string' && q.entityId) add('entity_id = ?', q.entityId.slice(0, 100));
  if (typeof q.q === 'string' && q.q.trim()) add('(summary ILIKE ? OR actor ILIKE ? OR entity_id ILIKE ?)', `%${q.q.trim().slice(0, 100)}%`);
  const limit = Math.min(Math.max(parseInt(q.limit, 10) || 50, 1), 500);
  const offset = Math.max(parseInt(q.offset, 10) || 0, 0);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  try {
    const [rows, total] = await Promise.all([
      pool.query(
        `SELECT id, actor, action, entity, entity_id, summary, details, ip, created_at
           FROM audit_logs ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ${limit} OFFSET ${offset}`,
        values,
      ),
      pool.query(`SELECT COUNT(*)::int AS n FROM audit_logs ${whereSql}`, values),
    ]);
    res.json({ total: total.rows[0].n, items: rows.rows.map(mapAudit) });
  } catch (err) { next(err); }
}

const mapAudit = (r) => ({
  id: String(r.id),
  actor: r.actor,
  action: r.action,
  entity: r.entity,
  entityId: r.entity_id,
  summary: r.summary,
  details: r.details,
  ip: r.ip,
  createdAt: new Date(r.created_at).toISOString(),
});

module.exports = { logAudit, diff, listAuditLogs, mapAudit };
