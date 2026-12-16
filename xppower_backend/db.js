// xppower_backend/db.js
// Cấu hình lấy từ biến môi trường (giữ giá trị mặc định cũ để chạy local không cần sửa gì).
const { Pool } = require('pg');

const pool = new Pool({
  user: process.env.PGUSER || 'postgres',
  host: process.env.PGHOST || 'localhost',
  database: process.env.PGDATABASE || 'xppower_db',
  password: process.env.PGPASSWORD || '123',
  port: Number(process.env.PGPORT) || 5432,
  max: Number(process.env.PGPOOL_MAX) || 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

// Không có handler này, một kết nối rảnh bị PostgreSQL ngắt (restart DB, mất mạng) sẽ làm sập cả process Node.
pool.on('error', (err) => console.error('⚠️  Lỗi kết nối PostgreSQL (idle client):', err.message));

module.exports = pool;
