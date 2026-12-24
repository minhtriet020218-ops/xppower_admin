// xppower_backend/schema.js
// Tạo bảng + migration an toàn (chạy lại nhiều lần không sao, không xoá dữ liệu cũ).
// Thứ tự: bảng lõi (assets/staff/users/audit) -> canteen -> trang cá nhân (personalDb.js, cần users).
const pool = require('./db');
const { config } = require('./config');
const { DEFAULT_SHIFT_TIMES } = require('./constants');

async function initCoreTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS assets (
      id SERIAL PRIMARY KEY,
      it_asset_code VARCHAR(255) UNIQUE NOT NULL,
      hostname VARCHAR(255),
      category VARCHAR(255),
      product VARCHAR(255),
      production_line VARCHAR(255),
      finance_asset_code VARCHAR(255),
      po_invoice VARCHAR(255),
      serial_number VARCHAR(255),
      computer_description TEXT,
      asset_status VARCHAR(50) DEFAULT 'In Stock',
      staff_code VARCHAR(255),
      assigned_to VARCHAR(255),
      mail_user VARCHAR(255),
      department VARCHAR(255),
      managed_by VARCHAR(255),
      managed_by_group VARCHAR(255),
      purchase_date VARCHAR(255),
      note TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS staff (
      id SERIAL PRIMARY KEY,
      staff_code VARCHAR(50) UNIQUE NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      position VARCHAR(100),
      department VARCHAR(100),
      email VARCHAR(150),
      hire_date VARCHAR(50),
      shift VARCHAR(50),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    -- Bảng users cho trung tâm cài đặt & phân quyền
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      email VARCHAR(150),
      department VARCHAR(100),
      role VARCHAR(20) NOT NULL DEFAULT 'USER',
      status VARCHAR(20) NOT NULL DEFAULT 'Hoạt động',
      password_hash VARCHAR(255) NOT NULL,
      permissions JSONB DEFAULT '[]'::jsonb,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    -- Nhật ký hệ thống
    CREATE TABLE IF NOT EXISTS audit_logs (
      id BIGSERIAL PRIMARY KEY,
      actor VARCHAR(50) NOT NULL,
      action VARCHAR(40) NOT NULL,
      entity VARCHAR(30) NOT NULL,
      entity_id VARCHAR(100),
      summary TEXT,
      details JSONB,
      ip VARCHAR(64),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity, entity_id, created_at DESC);

    -- Migration (an toàn với bảng đã có dữ liệu)
    ALTER TABLE assets
      ADD COLUMN IF NOT EXISTS image_url VARCHAR(500),
      ADD COLUMN IF NOT EXISTS mac_address_wireless VARCHAR(50),
      ADD COLUMN IF NOT EXISTS mac_address_lan VARCHAR(50),
      ADD COLUMN IF NOT EXISTS ip_address VARCHAR(100),
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP;

    -- token_version: tăng khi đổi mật khẩu => mọi phiên đăng nhập cũ hết hiệu lực
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

    -- Index cho danh sách sắp theo ngày tạo và cho Trang cá nhân (tìm thiết bị theo người dùng)
    CREATE INDEX IF NOT EXISTS idx_assets_created ON assets(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_assets_staff_lower ON assets(lower(staff_code));
    CREATE INDEX IF NOT EXISTS idx_assets_managed_lower ON assets(lower(managed_by));
    CREATE INDEX IF NOT EXISTS idx_assets_line ON assets(production_line);
  `);

  if (!config.seed.sampleData) return;

  // Seed dữ liệu mẫu nếu bảng trống (EXISTS nhanh hơn COUNT(*) trên bảng lớn). Tắt bằng SEED_SAMPLE_DATA=false
  const { rows: [empty] } = await pool.query(`
    SELECT NOT EXISTS (SELECT 1 FROM assets) AS assets, NOT EXISTS (SELECT 1 FROM staff) AS staff`);

  if (empty.assets) {
    await pool.query(`
      INSERT INTO assets (
        it_asset_code, hostname, category, product, production_line,
        finance_asset_code, po_invoice, serial_number, computer_description,
        asset_status, staff_code, assigned_to, department, managed_by_group
      ) VALUES
      ('ASSET-1215', 'PC-VN-01', 'Laptop', 'Dell Vostro', 'PS Production', 'TOOL-01', 'PO-991', '5KSGHB3', 'Dell Vostro 3400, i7', 'In Stock', 'VN2612246', 'Nguyen Van A', 'PS Production', 'Asia - Vietnam'),
      ('ASSET-1216', 'PC-VN-02', 'Monitor', 'Dell UltraSharp', 'ENG-PS-IDL', 'TOOL-02', 'PO-992', '7X99LP2', 'Man hinh 24 inch', 'In Use', 'VN2612247', 'Tran Van B', 'ENG-PS-IDL', 'Asia - Vietnam'),
      ('ASSET-1217', 'PC-VN-03', 'Desktop', 'HP ProDesk', 'IE-IDL', 'TOOL-03', 'PO-993', 'MXL239', 'HP ProDesk 400', 'In Use', 'VN2612248', 'Le Thi C', 'IE-IDL', 'Asia - Vietnam')
      ON CONFLICT (it_asset_code) DO NOTHING`);
    console.log('🌱 Đã nạp dữ liệu mẫu tài sản!');
  }
  if (empty.staff) {
    await pool.query(`
      INSERT INTO staff (staff_code, full_name, position, department, email, hire_date, shift)
      SELECT
          'VN' || (2610768 + i)::text,
          (ARRAY['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đỗ', 'Bùi'])[floor(random() * 8 + 1)] || ' ' ||
          (ARRAY['Văn', 'Thị', 'Minh', 'Hoàng', 'Thụy', 'Anh', 'Quang', 'Đức'])[floor(random() * 8 + 1)] || ' ' ||
          (ARRAY['Anh', 'Bình', 'Chân', 'Dũng', 'Giang', 'Hà', 'Hùng', 'Linh', 'Mai', 'Nam', 'Tùng', 'Vinh'])[floor(random() * 12 + 1)],
          (ARRAY['Intern', 'Staff', 'Engineer', 'Team Leader', 'Manager'])[floor(random() * 5 + 1)],
          (ARRAY['CUSTOMS', 'PS Production', 'Engineering', 'FINANCE', 'QA/QC'])[floor(random() * 5 + 1)],
          'employee' || i || '@xppower.com',
          TO_CHAR(CURRENT_DATE - (floor(random() * 365)::int * INTERVAL '1 day'), 'YYYY-MM-DD'),
          (ARRAY['ca HC', 'Ca 1', 'Ca 2', 'Ca 3', '-- Chưa gán --'])[floor(random() * 5 + 1)]
      FROM generate_series(1, 150) AS s(i)
      ON CONFLICT (staff_code) DO NOTHING`);
    console.log('🌱 Đã nạp tự động 150 nhân viên mẫu vào bảng staff!');
  }
}

async function initCanteenTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS canteen_deadlines (
      id SERIAL PRIMARY KEY,
      shift_name VARCHAR(50) UNIQUE NOT NULL,
      start_time VARCHAR(20),
      end_time VARCHAR(20),
      deadline_hours INT DEFAULT 2
    );

    CREATE TABLE IF NOT EXISTS canteen_dishes (
      id SERIAL PRIMARY KEY,
      dish_name VARCHAR(150) NOT NULL,
      categories TEXT[], -- Mảng các nhóm món (món mặn, món phụ...)
      status VARCHAR(20) DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS canteen_menus (
      id SERIAL PRIMARY KEY,
      menu_date VARCHAR(20) NOT NULL,
      shift_name VARCHAR(50) NOT NULL,
      main_dish VARCHAR(150),
      sub_dish_1 VARCHAR(150),
      sub_dish_2 VARCHAR(150),
      veggie_dish VARCHAR(150),
      soup_dish VARCHAR(150),
      dessert VARCHAR(150),
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS canteen_guest_bookings (
      id SERIAL PRIMARY KEY,
      booking_date VARCHAR(20),
      shift_name VARCHAR(50),
      dish_type VARCHAR(50),
      guest_name VARCHAR(150),
      company VARCHAR(150),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    ALTER TABLE canteen_dishes ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
    ALTER TABLE canteen_menus ADD COLUMN IF NOT EXISTS updated_by VARCHAR(50),
                              ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
    ALTER TABLE canteen_guest_bookings ADD COLUMN IF NOT EXISTS quantity INT NOT NULL DEFAULT 1,
                                       ADD COLUMN IF NOT EXISTS created_by VARCHAR(50);
    CREATE INDEX IF NOT EXISTS idx_guest_date ON canteen_guest_bookings(booking_date);
  `);

  // Mỗi (ngày, ca) chỉ 1 menu. Xoá bản trùng (nếu có) trước khi tạo UNIQUE index để không lỗi khởi động.
  await pool.query(`
    DELETE FROM canteen_menus a USING canteen_menus b
     WHERE a.menu_date = b.menu_date AND a.shift_name = b.shift_name AND a.id < b.id;
    CREATE UNIQUE INDEX IF NOT EXISTS uq_canteen_menu_day_shift ON canteen_menus(menu_date, shift_name);
  `);

  // Ca + hạn chót mặc định (không ghi đè cấu hình đã lưu)
  await pool.query(
    `INSERT INTO canteen_deadlines (shift_name, start_time, end_time, deadline_hours)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::int[])
     ON CONFLICT (shift_name) DO NOTHING`,
    [
      DEFAULT_SHIFT_TIMES.map((s) => s.shift), DEFAULT_SHIFT_TIMES.map((s) => s.start),
      DEFAULT_SHIFT_TIMES.map((s) => s.end), DEFAULT_SHIFT_TIMES.map(() => 2),
    ],
  );

  if (config.seed.sampleData) {
    await pool.query(`
      INSERT INTO canteen_dishes (dish_name, categories)
      SELECT * FROM (VALUES
        ('bún xì dầu đậu hũ', ARRAY['veggie_1']),
        ('canh rau đay', ARRAY['soup']),
        ('chuối hột', ARRAY['dessert']),
        ('gà chiên mắm', ARRAY['meat_1', 'meat_2', 'meat_main'])
      ) AS v(name, cats)
      WHERE NOT EXISTS (SELECT 1 FROM canteen_dishes)`);
  }
}

module.exports = { initCoreTables, initCanteenTables };
