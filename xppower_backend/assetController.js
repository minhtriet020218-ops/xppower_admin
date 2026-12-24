// xppower_backend/assetController.js
// Quản lý tài sản: danh sách, thêm/sửa/xoá (kèm ảnh), import CSV hàng loạt, bàn giao, thu hồi, lịch sử.
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const pool = require('./db');
const { config } = require('./config');
const { ASSET_FIELDS, ASSET_KEYS, mapAssetRow, cleanValue } = require('./assetMapper');
const { ASSET_STATUSES } = require('./constants');
const { logAudit, diff, mapAudit } = require('./audit');

// ---------------------------------------------------------------- Upload ảnh
const UPLOAD_DIR = config.uploads.dir;
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_IMAGE_SIZE = config.uploads.maxImageMb * 1024 * 1024;
const IMAGE_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    // Đuôi file lấy theo mimetype đã whitelist, không tin tên file do client gửi
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + IMAGE_EXTENSIONS[file.mimetype]),
  }),
  limits: { fileSize: MAX_IMAGE_SIZE, files: 1, fields: 50 },
  fileFilter: (req, file, cb) => {
    if (IMAGE_EXTENSIONS[file.mimetype]) return cb(null, true);
    cb(new Error('Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF!'));
  },
});

/** Middleware nhận 1 file ở field "image" (tùy chọn). Request JSON thông thường vẫn đi qua bình thường. */
exports.uploadImage = (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE' ? `Ảnh vượt quá ${config.uploads.maxImageMb}MB!` : err.message;
    return res.status(400).json({ message });
  });
};

/** Xóa file ảnh trên đĩa (best-effort). Chỉ xóa trong thư mục uploads, chống path traversal. */
const removeImageFile = async (imageUrl) => {
  if (typeof imageUrl !== 'string' || !imageUrl.startsWith('/uploads/')) return;
  try {
    await fs.promises.unlink(path.join(UPLOAD_DIR, path.basename(imageUrl)));
  } catch (_) { /* file không còn tồn tại thì bỏ qua */ }
};

exports.UPLOAD_DIR = UPLOAD_DIR;

const isId = (v) => /^\d+$/.test(String(v));
const toIds = (ids) => (Array.isArray(ids) ? [...new Set(ids.filter(isId).map(Number))] : []);
const isTrue = (v) => v === true || v === 'true' || v === '1';

/** Chuẩn hoá trạng thái: rỗng -> In Stock, không thuộc danh mục -> "Không xác định" */
const normalizeStatus = (v) => (!v ? 'In Stock' : ASSET_STATUSES.includes(v) ? v : 'Không xác định');

const pgError = (res, err, fallbackConflict) => {
  if (err.code === '23505') return res.status(409).json({ message: fallbackConflict });
  if (err.code === '22001') return res.status(400).json({ message: 'Có trường dữ liệu quá dài.' });
  return null;
};

// ---------------------------------------------------------------- CRUD
// GET /api/v1/assets
exports.list = async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM assets ORDER BY created_at DESC, id DESC');
    res.json(rows.map(mapAssetRow));
  } catch (err) { next(err); }
};

/**
 * POST /api/v1/assets — nhận JSON hoặc multipart/form-data (kèm file ở field "image").
 * imageUrl luôn do server quyết định, không nhận từ client.
 */
exports.create = async (req, res, next) => {
  const b = req.body || {};
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
  const itAssetCode = cleanValue(b.itAssetCode);
  if (!itAssetCode) {
    await removeImageFile(imageUrl);
    return res.status(400).json({ message: 'Vui lòng nhập IT Asset Code.' });
  }

  const cols = ASSET_FIELDS.map(([, col]) => col).concat('image_url');
  const values = ASSET_FIELDS.map(([key]) => cleanValue(b[key]) ?? null).concat(imageUrl);
  values[cols.indexOf('asset_status')] = normalizeStatus(values[cols.indexOf('asset_status')]);

  try {
    const { rows } = await pool.query(
      `INSERT INTO assets (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
      values,
    );
    const asset = mapAssetRow(rows[0]);
    logAudit(pool, req, { action: 'create', entity: 'asset', entityId: asset.id, summary: `Tạo tài sản ${asset.itAssetCode}` });
    res.status(201).json(asset);
  } catch (err) {
    await removeImageFile(imageUrl); // không để lại file mồ côi khi tạo thất bại
    if (pgError(res, err, `Mã tài sản "${itAssetCode}" đã tồn tại.`)) return;
    next(err);
  }
};

/**
 * PUT /api/v1/assets/:id — chỉ ghi các trường client gửi lên (gửi thiếu không bị ghi NULL).
 * Có file mới -> thay ảnh và xóa ảnh cũ. removeImage=true -> xoá ảnh. Không có gì -> giữ nguyên ảnh.
 */
exports.update = async (req, res, next) => {
  const { id } = req.params;
  const b = req.body || {};
  const newImageUrl = req.file ? `/uploads/${req.file.filename}` : null;
  const removeImage = !newImageUrl && isTrue(b.removeImage);
  const fail = async (status, message) => {
    await removeImageFile(newImageUrl);
    return res.status(status).json({ message });
  };
  if (!isId(id)) return fail(400, 'ID không hợp lệ.');

  const sets = [];
  const values = [];
  for (const [key, col] of ASSET_FIELDS) {
    let v = cleanValue(b[key]);
    if (v === undefined) continue;
    if (key === 'itAssetCode' && !v) return fail(400, 'IT Asset Code không được để trống.');
    if (key === 'assetStatus') v = normalizeStatus(v);
    values.push(v);
    sets.push(`${col} = $${values.length}`);
  }
  if (newImageUrl) { values.push(newImageUrl); sets.push(`image_url = $${values.length}`); }
  if (removeImage) sets.push('image_url = NULL');
  if (sets.length === 0) return fail(400, 'Không có dữ liệu để cập nhật.');
  sets.push('updated_at = now()');
  values.push(id);

  try {
    // CTE lấy bản cũ và cập nhật trong CÙNG một câu lệnh (để xoá ảnh cũ + ghi lịch sử thay đổi)
    const { rows } = await pool.query(
      `WITH old AS (SELECT * FROM assets WHERE id = $${values.length} FOR UPDATE)
       UPDATE assets a SET ${sets.join(', ')}
         FROM old WHERE a.id = old.id
       RETURNING a.*, to_jsonb(old) AS old_row`,
      values,
    );
    if (rows.length === 0) return fail(404, 'Không tìm thấy tài sản cần sửa!');
    const oldRow = rows[0].old_row;
    if ((newImageUrl || removeImage) && oldRow.image_url !== newImageUrl) await removeImageFile(oldRow.image_url);

    const asset = mapAssetRow(rows[0]);
    const changes = diff(mapAssetRow(oldRow), asset, [...ASSET_KEYS, 'imageUrl']);
    if (Object.keys(changes).length) {
      logAudit(pool, req, {
        action: 'update', entity: 'asset', entityId: asset.id,
        summary: `Sửa tài sản ${asset.itAssetCode}: ${Object.keys(changes).join(', ')}`, details: { changes },
      });
    }
    res.json(asset);
  } catch (err) {
    await removeImageFile(newImageUrl);
    if (pgError(res, err, 'Mã tài sản đã tồn tại ở thiết bị khác.')) return;
    next(err);
  }
};

/** DELETE /api/v1/assets  body { ids: [...] } — xoá nhiều tài sản */
exports.remove = async (req, res, next) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ message: 'Danh sách ID không hợp lệ!' });
  const intIds = toIds(ids);
  if (intIds.length === 0) return res.status(400).json({ message: 'Danh sách ID không hợp lệ!' });

  try {
    // DELETE ... RETURNING lấy luôn đường dẫn ảnh, thay cho SELECT rồi DELETE
    const { rows } = await pool.query(
      'DELETE FROM assets WHERE id = ANY($1::int[]) RETURNING id, it_asset_code, image_url', [intIds]);
    await Promise.all(rows.map((r) => removeImageFile(r.image_url)));
    for (const r of rows) {
      logAudit(pool, req, { action: 'delete', entity: 'asset', entityId: r.id, summary: `Thanh lý/xoá tài sản ${r.it_asset_code}` });
    }
    res.json({ message: 'Xóa thành công các tài sản đã chọn', deletedIds: rows.map((r) => String(r.id)) });
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Import hàng loạt
const MAX_IMPORT_ROWS = 5000;

/**
 * POST /api/v1/assets/import  { rows: AssetDTO[], mode: 'skip' | 'update' }
 * Chạy trong 1 transaction, mỗi dòng 1 SAVEPOINT: dòng lỗi bị bỏ qua, các dòng khác vẫn được lưu.
 * mode=skip (mặc định): mã đã tồn tại -> bỏ qua. mode=update: cập nhật các ô KHÔNG trống.
 */
exports.importRows = async (req, res, next) => {
  const { rows: input, mode = 'skip' } = req.body || {};
  if (!Array.isArray(input) || input.length === 0) return res.status(400).json({ message: 'File không có dòng dữ liệu nào.' });
  if (input.length > MAX_IMPORT_ROWS) return res.status(400).json({ message: `Mỗi lần import tối đa ${MAX_IMPORT_ROWS} dòng.` });
  if (!['skip', 'update'].includes(mode)) return res.status(400).json({ message: 'Chế độ import không hợp lệ.' });

  const cols = ASSET_FIELDS.map(([, col]) => col);
  // Ô trạng thái trống: dòng mới = 'In Stock', dòng cập nhật = giữ trạng thái cũ
  const placeholders = cols.map((c, i) => (c === 'asset_status' ? `COALESCE($${i + 1}, 'In Stock')` : `$${i + 1}`)).join(', ');
  const conflict = mode === 'update'
    ? `DO UPDATE SET ${cols.filter((c) => c !== 'it_asset_code').map((c) => (c === 'asset_status'
      ? `${c} = COALESCE(NULLIF($${cols.indexOf(c) + 1}, ''), assets.${c})`
      : `${c} = COALESCE(NULLIF(EXCLUDED.${c}, ''), assets.${c})`)).join(', ')}, updated_at = now()`
    : 'DO NOTHING';
  const sql = `INSERT INTO assets (${cols.join(', ')}) VALUES (${placeholders})
               ON CONFLICT (it_asset_code) ${conflict}
               RETURNING *, (xmax = 0) AS inserted`;

  const result = { created: 0, updated: 0, skipped: 0, errors: [], items: [] };
  const seen = new Set();
  try {
    await pool.withTransaction(async (db) => {
      for (let i = 0; i < input.length; i++) {
        const r = input[i] || {};
        const line = Number(r.__line) || i + 2; // số dòng trong file (dòng 1 là tiêu đề)
        const code = cleanValue(r.itAssetCode);
        if (!code) { result.errors.push({ line, message: 'Thiếu IT Asset Code' }); continue; }
        if (seen.has(code.toLowerCase())) { result.skipped++; result.errors.push({ line, code, message: 'Trùng mã trong file' }); continue; }
        seen.add(code.toLowerCase());

        const values = ASSET_FIELDS.map(([key]) => {
          const v = cleanValue(r[key]);
          if (key === 'assetStatus') return v ? normalizeStatus(v) : null;
          return v || null;
        });
        await db.query('SAVEPOINT row_sp');
        try {
          const { rows } = await db.query(sql, values);
          await db.query('RELEASE SAVEPOINT row_sp');
          if (rows.length === 0) { result.skipped++; continue; }
          if (rows[0].inserted) result.created++; else result.updated++;
          result.items.push(mapAssetRow(rows[0]));
        } catch (err) {
          await db.query('ROLLBACK TO SAVEPOINT row_sp');
          result.errors.push({ line, code, message: err.code === '22001' ? 'Có ô dữ liệu quá dài' : 'Không lưu được dòng này' });
        }
      }
      await logAudit(db, req, {
        action: 'import', entity: 'asset',
        summary: `Import ${input.length} dòng: ${result.created} mới, ${result.updated} cập nhật, ${result.skipped} bỏ qua, ${result.errors.length} lỗi`,
        details: { mode, created: result.created, updated: result.updated, skipped: result.skipped, errors: result.errors.slice(0, 50) },
      });
    });
    res.json(result);
  } catch (err) { next(err); }
};

// ---------------------------------------------------------------- Bàn giao / Thu hồi
/**
 * POST /api/v1/assets/handover { ids, staffCode, assignedTo, mailUser?, department?, note? }
 * Gán thiết bị cho người dùng và chuyển trạng thái sang "In Use".
 */
exports.handover = async (req, res, next) => {
  const b = req.body || {};
  const ids = toIds(b.ids);
  const staffCode = cleanValue(b.staffCode) || null;
  const assignedTo = cleanValue(b.assignedTo) || null;
  const mailUser = cleanValue(b.mailUser) || null;
  const department = cleanValue(b.department) || null;
  const note = cleanValue(b.note) || null;
  if (ids.length === 0) return res.status(400).json({ message: 'Chưa chọn tài sản cần bàn giao.' });
  if (!staffCode && !assignedTo) return res.status(400).json({ message: 'Nhập mã nhân viên hoặc tên người nhận.' });
  if (note && note.length > 300) return res.status(400).json({ message: 'Ghi chú tối đa 300 ký tự.' });

  try {
    const items = await pool.withTransaction(async (db) => {
      const { rows } = await db.query(
        `WITH old AS (SELECT id, staff_code, assigned_to, mail_user, department, asset_status FROM assets WHERE id = ANY($1::int[]) FOR UPDATE)
         UPDATE assets a SET staff_code = $2, assigned_to = $3,
                mail_user = COALESCE($4, a.mail_user), department = COALESCE($5, a.department),
                asset_status = 'In Use', updated_at = now()
           FROM old WHERE a.id = old.id
         RETURNING a.*, to_jsonb(old) AS old_row`,
        [ids, staffCode, assignedTo, mailUser, department],
      );
      for (const r of rows) {
        await logAudit(db, req, {
          action: 'handover', entity: 'asset', entityId: r.id,
          summary: `Bàn giao ${r.it_asset_code} cho ${assignedTo || staffCode}${staffCode && assignedTo ? ` (${staffCode})` : ''}`,
          details: { from: r.old_row, to: { staffCode, assignedTo, mailUser, department }, note },
        });
      }
      return rows.map(mapAssetRow);
    });
    if (items.length === 0) return res.status(404).json({ message: 'Không tìm thấy tài sản.' });
    res.json({ message: `Đã bàn giao ${items.length} tài sản.`, items });
  } catch (err) {
    if (pgError(res, err, 'Dữ liệu bị trùng.')) return;
    next(err);
  }
};

/**
 * POST /api/v1/assets/recall { ids, status?, note? }
 * Thu hồi thiết bị về kho: bỏ người đang dùng, trạng thái mặc định "In Stock" (có thể chọn Damaged...).
 */
exports.recall = async (req, res, next) => {
  const b = req.body || {};
  const ids = toIds(b.ids);
  const status = b.status ? String(b.status) : 'In Stock';
  const note = cleanValue(b.note) || null;
  if (ids.length === 0) return res.status(400).json({ message: 'Chưa chọn tài sản cần thu hồi.' });
  if (!ASSET_STATUSES.includes(status) || status === 'In Use') return res.status(400).json({ message: 'Trạng thái sau thu hồi không hợp lệ.' });
  if (note && note.length > 300) return res.status(400).json({ message: 'Ghi chú tối đa 300 ký tự.' });

  try {
    const items = await pool.withTransaction(async (db) => {
      const { rows } = await db.query(
        `WITH old AS (SELECT id, staff_code, assigned_to, mail_user, asset_status FROM assets WHERE id = ANY($1::int[]) FOR UPDATE)
         UPDATE assets a SET staff_code = NULL, assigned_to = NULL, mail_user = NULL, asset_status = $2, updated_at = now()
           FROM old WHERE a.id = old.id
         RETURNING a.*, to_jsonb(old) AS old_row`,
        [ids, status],
      );
      for (const r of rows) {
        const from = r.old_row.assigned_to || r.old_row.staff_code;
        await logAudit(db, req, {
          action: 'recall', entity: 'asset', entityId: r.id,
          summary: `Thu hồi ${r.it_asset_code}${from ? ` từ ${from}` : ''} -> ${status}`,
          details: { from: r.old_row, status, note },
        });
      }
      return rows.map(mapAssetRow);
    });
    if (items.length === 0) return res.status(404).json({ message: 'Không tìm thấy tài sản.' });
    res.json({ message: `Đã thu hồi ${items.length} tài sản.`, items });
  } catch (err) { next(err); }
};

// GET /api/v1/assets/:id/history — lịch sử thay đổi của 1 tài sản (cả khi đã bị xoá)
exports.history = async (req, res, next) => {
  if (!isId(req.params.id)) return res.status(400).json({ message: 'ID không hợp lệ.' });
  try {
    const { rows } = await pool.query(
      `SELECT * FROM audit_logs WHERE entity = 'asset' AND entity_id = $1 ORDER BY created_at DESC, id DESC LIMIT 200`,
      [String(req.params.id)],
    );
    res.json(rows.map(mapAudit));
  } catch (err) { next(err); }
};

exports._test = { normalizeStatus, toIds };
