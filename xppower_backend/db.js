// xppower_backend/db.js
// Cấu hình lấy từ config.js (file .env / biến môi trường), mặc định giống bản cũ để chạy local không cần sửa gì.
const { Pool, types } = require('pg');
const { config } = require('./config');

// Cột DATE (OID 1082) trả về chuỗi 'YYYY-MM-DD' thay vì Date (tránh lệch múi giờ khi đổi sang JSON)
types.setTypeParser(1082, (v) => v);

const c = config.db;
const pool = new Pool({
  ...(c.connectionString ? { connectionString: c.connectionString } : {
    user: c.user,
    host: c.host,
    database: c.database,
    password: c.password,
    port: c.port,
  }),
  ssl: c.ssl ? { rejectUnauthorized: false } : undefined,
  max: c.max,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

// Không có handler này, một kết nối rảnh bị PostgreSQL ngắt (restart DB, mất mạng) sẽ làm sập cả process Node.
pool.on('error', (err) => console.error('⚠️  Lỗi kết nối PostgreSQL (idle client):', err.message));

/** Chạy fn(client) trong 1 transaction; tự ROLLBACK khi lỗi. */
pool.withTransaction = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};

module.exports = pool;
