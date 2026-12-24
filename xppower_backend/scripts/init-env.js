// npm run init-env  — tạo file .env từ .env.example và sinh sẵn JWT_SECRET ngẫu nhiên.
// Chạy lại khi đã có .env: chỉ bổ sung JWT_SECRET nếu đang trống, không ghi đè giá trị bạn đã sửa.
// Thêm cờ --force để tạo lại .env từ đầu.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const example = path.join(root, '.env.example');
const target = path.join(root, '.env');
const force = process.argv.includes('--force');

const secret = () => crypto.randomBytes(48).toString('base64url');

if (!fs.existsSync(example)) {
  console.error('❌ Không tìm thấy .env.example');
  process.exit(1);
}

if (fs.existsSync(target) && !force) {
  const text = fs.readFileSync(target, 'utf8');
  if (/^JWT_SECRET=\s*$/m.test(text)) {
    fs.writeFileSync(target, text.replace(/^JWT_SECRET=\s*$/m, `JWT_SECRET=${secret()}`));
    console.log('🔑 .env đã có sẵn — đã sinh JWT_SECRET mới.');
  } else {
    console.log('ℹ️  .env đã có sẵn, giữ nguyên. Dùng "npm run init-env -- --force" để tạo lại.');
  }
  process.exit(0);
}

const text = fs.readFileSync(example, 'utf8').replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret()}`);
fs.writeFileSync(target, text);
console.log(`✅ Đã tạo ${path.relative(process.cwd(), target) || '.env'} — mở file để sửa thông tin PostgreSQL (PGPASSWORD...).`);
