#!/usr/bin/env node
// xppower_backend/scripts/sql.js
// Chạy câu lệnh SQL vào đúng database của ứng dụng (đọc kết nối từ xppower_backend/.env), không cần pgAdmin / psql.
//
//   npm run sql -- "SELECT id, username, role FROM users"
//   npm run sql -- -f duong/dan/file.sql
//   npm run sql -- --yes "DELETE FROM meal_orders"      (UPDATE / DELETE không có WHERE phải thêm --yes)
//
// Gọi trực tiếp cũng được (hữu ích trên PowerShell): node scripts/sql.js "SELECT ..."
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const usage = () => {
  console.log([
    'Cách dùng:',
    '  npm run sql -- "SELECT id, username, role FROM users"',
    '  npm run sql -- -f duong/dan/file.sql',
    '  npm run sql -- --yes "UPDATE ... (không có WHERE)"',
  ].join('\n'));
};

if (!args.length || args.includes('-h') || args.includes('--help')) {
  usage();
  process.exit(args.length ? 0 : 1);
}

/**
 * Đọc file .sql. File backup nhị phân (pgAdmin Backup dạng Custom / Tar) và backup dạng Plain có COPY / lệnh psql
 * không chạy được qua thư viện pg -> báo rõ cách khôi phục thay vì lỗi "invalid message format".
 * File UTF-16 (PowerShell dùng dấu ">" hay tạo ra) được tự chuyển sang chuỗi thường.
 */
function readSqlFile(full) {
  const buf = fs.readFileSync(full);
  const stop = (...lines) => { lines.forEach((l) => console.error(l)); process.exit(1); };

  if (buf.subarray(0, 5).toString('latin1') === 'PGDMP' || buf.subarray(257, 262).toString('latin1') === 'ustar') {
    stop('❌ Đây là file BACKUP nhị phân của PostgreSQL (dạng Custom / Tar), không phải file lệnh SQL.',
      '   Khôi phục bằng pgAdmin: tạo database trống -> chuột phải vào nó -> Restore... -> chọn file này.',
      `   Hoặc: pg_restore -U postgres --no-owner -d ten_database_trong "${full}"`);
  }

  let text;
  let utf16 = true;
  if (buf[0] === 0xff && buf[1] === 0xfe) text = buf.toString('utf16le');
  else if (buf[0] === 0xfe && buf[1] === 0xff) text = Buffer.from(buf.subarray(0, buf.length - (buf.length % 2))).swap16().toString('utf16le');
  else if (buf.length > 1 && buf[0] !== 0 && buf[1] === 0) text = buf.toString('utf16le');
  else { text = buf.toString('utf8'); utf16 = false; }
  text = text.replace(/^\uFEFF/, '');

  if (text.includes('\0')) stop('❌ File này là dữ liệu nhị phân, không phải văn bản SQL.');
  if (/^\\(restrict|connect|c)\b/m.test(text) || /^COPY\s.+\sFROM\s+stdin/im.test(text)) {
    stop('❌ Đây là file BACKUP dạng Plain (có lệnh COPY / lệnh riêng của psql), phải chạy bằng psql:',
      `   psql -U postgres -d ten_database_trong -f "${full}"`,
      ...(utf16 ? ['   File đang ở mã hoá UTF-16: mở bằng VS Code, lưu lại dạng UTF-8 trước khi chạy psql.'] : []));
  }
  return text;
}

const force = args.includes('--yes');
const rest = args.filter((a) => a !== '--yes');
let sql;
const fIdx = rest.indexOf('-f');
if (fIdx !== -1) {
  const file = rest[fIdx + 1];
  if (!file) { usage(); process.exit(1); }
  const full = path.resolve(process.env.INIT_CWD || process.cwd(), file); // INIT_CWD = thư mục bạn gõ lệnh npm
  if (!fs.existsSync(full)) { console.error(`❌ Không thấy file: ${full}`); process.exit(1); }
  sql = readSqlFile(full);
} else {
  sql = rest.join(' ');
}
sql = sql.trim();
if (!sql) { usage(); process.exit(1); }

// Chặn lỡ tay: UPDATE / DELETE mà không có WHERE sẽ sửa / xoá TẤT CẢ các dòng.
const noComments = sql.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ');
if (!force && /\b(update|delete\s+from)\b/i.test(noComments) && !/\bwhere\b/i.test(noComments)) {
  console.error('❌ Câu UPDATE / DELETE không có WHERE sẽ tác động lên TẤT CẢ các dòng.');
  console.error('   Thêm điều kiện WHERE, hoặc nếu chắc chắn thì thêm --yes.');
  process.exit(1);
}

const pool = require('../db');
const { config } = require('../config');

/** Rút gọn giá trị dài cho bảng dễ đọc */
const show = (v) => {
  if (v === null || v === undefined) return v;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') v = JSON.stringify(v);
  const s = String(v);
  return s.length > 60 ? `${s.slice(0, 57)}...` : s;
};

const printResult = (r) => {
  if (r.fields && r.fields.length) {
    if (r.rows.length) console.table(r.rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, show(v)]))));
    console.log(`(${r.rows.length} dòng)`);
  } else {
    console.log(`✅ ${r.command || 'OK'}${typeof r.rowCount === 'number' ? `: ${r.rowCount} dòng bị ảnh hưởng` : ''}`);
  }
};

(async () => {
  const db = config.db.connectionString ? 'DATABASE_URL' : `${config.db.database}@${config.db.host}:${config.db.port}`;
  console.log(`🗄️  Database: ${db}`);
  try {
    const result = await pool.query(sql);
    (Array.isArray(result) ? result : [result]).forEach(printResult);
    process.exitCode = 0;
  } catch (err) {
    console.error(`❌ Lỗi SQL: ${err.message}`);
    if (err.position) {
      const pos = Number(err.position);
      console.error(`   ...gần: ${sql.slice(Math.max(0, pos - 30), pos + 30).replace(/\s+/g, ' ')}`);
    }
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
