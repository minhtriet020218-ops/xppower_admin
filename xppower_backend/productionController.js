// xppower_backend/productionController.js
// Productions: thống kê, sơ đồ nhóm line -> line -> thiết bị, danh sách line (đều tính từ bảng assets thật).
const pool = require('./db');
const { mapAssetRow } = require('./assetMapper');

const toInt = (v) => parseInt(v, 10) || 0;
const UNGROUPED = 'Chưa có nhóm';
const NO_LINE = 'Chưa gán line';

// GET /api/v1/productions/stats
exports.getStats = async (req, res, next) => {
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
    res.json({
      totalLines: toInt(t.lines),
      totalDevices: toInt(t.devices),
      totalCategories: toInt(t.categories),
      topLines: topLines.rows.map((r) => ({ name: r.name, count: toInt(r.count) })),
      categoryDistribution: categories.rows.map((r) => ({ category: r.category, count: toInt(r.count) })),
    });
  } catch (err) { next(err); }
};

/** Đếm theo trạng thái: Dùng (In Use) / Hỏng (Damaged) / Khác */
const STATUS_COUNTS = `
  COUNT(*)::int AS total,
  COUNT(*) FILTER (WHERE asset_status = 'In Use')::int AS active,
  COUNT(*) FILTER (WHERE asset_status = 'Damaged')::int AS broken,
  COUNT(*) FILTER (WHERE asset_status IS DISTINCT FROM 'In Use' AND asset_status IS DISTINCT FROM 'Damaged')::int AS other`;

// GET /api/v1/productions/map — nhóm line (managed_by_group) -> line (production_line)
exports.getMap = async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT COALESCE(NULLIF(managed_by_group, ''), '${UNGROUPED}') AS grp,
             COALESCE(NULLIF(production_line, ''), '${NO_LINE}') AS line,
             ${STATUS_COUNTS},
             mode() WITHIN GROUP (ORDER BY NULLIF(managed_by, '')) AS owner
        FROM assets
       GROUP BY 1, 2
       ORDER BY 1, 2`);
    const groups = new Map();
    for (const r of rows) {
      const g = groups.get(r.grp) || { groupName: r.grp, managers: new Map(), totalDevices: 0, activeCount: 0, brokenCount: 0, otherCount: 0, lines: [] };
      g.totalDevices += r.total; g.activeCount += r.active; g.brokenCount += r.broken; g.otherCount += r.other;
      if (r.owner) g.managers.set(r.owner, (g.managers.get(r.owner) || 0) + r.total);
      g.lines.push({ code: r.line, owner: r.owner || null, total: r.total, active: r.active, broken: r.broken, other: r.other });
      groups.set(r.grp, g);
    }
    const result = [...groups.values()].map((g) => {
      const top = [...g.managers.entries()].sort((a, b) => b[1] - a[1])[0];
      const { managers, ...rest } = g;
      return { ...rest, managerName: top ? top[0] : null };
    }).sort((a, b) => (a.groupName === UNGROUPED) - (b.groupName === UNGROUPED) || a.groupName.localeCompare(b.groupName));
    const totalLines = new Set(rows.map((r) => r.line)).size;
    res.json({
      totalGroups: result.filter((g) => g.groupName !== UNGROUPED).length,
      totalLines,
      ungroupedLines: result.find((g) => g.groupName === UNGROUPED)?.lines.length || 0,
      groups: result,
    });
  } catch (err) { next(err); }
};

// GET /api/v1/productions/lines — mỗi line: số thiết bị theo trạng thái + theo loại
exports.getLines = async (req, res, next) => {
  try {
    const [lines, cats] = await Promise.all([
      pool.query(`
        SELECT COALESCE(NULLIF(production_line, ''), '${NO_LINE}') AS line, ${STATUS_COUNTS},
               array_remove(array_agg(DISTINCT NULLIF(managed_by, '')), NULL) AS managers,
               array_remove(array_agg(DISTINCT NULLIF(managed_by_group, '')), NULL) AS groups
          FROM assets GROUP BY 1 ORDER BY 2 DESC, 1`),
      pool.query(`
        SELECT COALESCE(NULLIF(production_line, ''), '${NO_LINE}') AS line,
               COALESCE(NULLIF(category, ''), 'Khác') AS category, COUNT(*)::int AS count
          FROM assets GROUP BY 1, 2 ORDER BY 3 DESC`),
    ]);
    const byLine = new Map();
    for (const c of cats.rows) {
      if (!byLine.has(c.line)) byLine.set(c.line, []);
      byLine.get(c.line).push({ category: c.category, count: c.count });
    }
    res.json(lines.rows.map((r) => ({
      line: r.line, total: r.total, active: r.active, broken: r.broken, other: r.other,
      managers: r.managers, groups: r.groups, categories: byLine.get(r.line) || [],
    })));
  } catch (err) { next(err); }
};

// GET /api/v1/productions/assets?line=&group=  — thiết bị của 1 line / 1 nhóm (xem chi tiết, xuất CSV)
exports.getAssets = async (req, res, next) => {
  const line = typeof req.query.line === 'string' ? req.query.line : null;
  const group = typeof req.query.group === 'string' ? req.query.group : null;
  if (!line && !group) return res.status(400).json({ message: 'Cần chọn line hoặc nhóm line.' });
  const where = [];
  const values = [];
  if (line) {
    values.push(line);
    where.push(line === NO_LINE ? "COALESCE(production_line, '') = ''" : `production_line = $${values.length}`);
    if (line === NO_LINE) values.pop();
  }
  if (group) {
    values.push(group);
    where.push(group === UNGROUPED ? "COALESCE(managed_by_group, '') = ''" : `managed_by_group = $${values.length}`);
    if (group === UNGROUPED) values.pop();
  }
  try {
    const { rows } = await pool.query(
      `SELECT * FROM assets WHERE ${where.join(' AND ')} ORDER BY production_line, it_asset_code LIMIT 5000`, values);
    res.json(rows.map(mapAssetRow));
  } catch (err) { next(err); }
};
