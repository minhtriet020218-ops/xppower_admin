// xppower_backend/seedUsers.js — chạy: npm run seed (tự tạo bảng nếu chưa có, chạy trước hay sau server đều được)
// Mật khẩu được băm scrypt trước khi lưu. Đổi mật khẩu mẫu bằng SEED_PASSWORD trong file .env.
const pool = require('./db');
const { config } = require('./config');
const { hashPassword } = require('./authToken');
const { initCoreTables, initCanteenTables } = require('./schema');
const { initPersonalTables } = require('./personalDb');

const SEED_PASSWORD = config.seed.password;
const SEED_ADMINS = config.seed.admins; // số user VNxxxxxxx được cấp ADMIN để test

const INSERT_SQL = `
  INSERT INTO users (username, full_name, email, department, role, status, password_hash, permissions)
  VALUES ($1, $2, $3, $4, $5, 'Hoạt động', $6, '[]'::jsonb)
  ON CONFLICT (username) DO NOTHING`;

async function seedUsers() {
  try {
    // Cùng thứ tự với server.js; bảng đã có thì giữ nguyên
    await initCoreTables();
    await initCanteenTables();
    await initPersonalTables();

    console.log('🔄 Đang tạo dữ liệu mẫu user dạng VNxxxxxxx...');
    const hash = await hashPassword(SEED_PASSWORD); // dùng chung 1 hash cho dữ liệu test

    await pool.query(INSERT_SQL, ['admin', 'Quản Trị Viên Hệ Thống', 'admin@xppower.com', 'IT Department', 'ADMIN', hash]);

    for (let i = 1; i <= 20; i++) {
      const username = `VN${Math.floor(1000000 + Math.random() * 9000000)}`;
      await pool.query(INSERT_SQL, [
        username, `Nhân Viên Test ${i}`, `${username.toLowerCase()}@xppower.com`,
        'PS Production', i <= SEED_ADMINS ? 'ADMIN' : 'USER', hash,
      ]);
    }

    console.log(`✅ Đã tạo xong các user mẫu (mật khẩu: ${SEED_PASSWORD === '123456' ? '123456 — nhớ đổi khi đưa lên internet!' : 'theo SEED_PASSWORD'}).`);
    await pool.end();
  } catch (err) {
    console.error('❌ Lỗi seed user:', err);
    process.exitCode = 1;
    await pool.end().catch(() => {});
  }
}

seedUsers();
