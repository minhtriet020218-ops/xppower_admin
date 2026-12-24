// xppower_backend/config.js
// Nạp file .env (nếu có) rồi gom TOÀN BỘ cấu hình của backend về một chỗ.
//
// Vì sao cần file này: Node.js KHÔNG tự đọc file .env. Trước đây code có dùng process.env.*
// nhưng không có gì nạp .env, nên mọi biến bạn ghi vào .env đều bị bỏ qua.
//
// Thứ tự ưu tiên: biến môi trường thật (export / Docker / PM2) > file .env > giá trị mặc định.
const fs = require('fs');
const path = require('path');

/** Đọc nội dung .env -> object. Hỗ trợ: KEY=VALUE, "chuỗi có dấu cách", 'nháy đơn', # chú thích, export KEY=... */
function parseEnv(text) {
  const out = {};
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2];
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.indexOf(quote, 1) > 0) {
      value = value.slice(1, value.indexOf(quote, 1));
      if (quote === '"') value = value.replace(/\\n/g, '\n').replace(/\\"/g, '"');
    } else {
      value = value.replace(/\s+#.*$/, '').trim(); // bỏ chú thích cuối dòng
    }
    out[m[1]] = value;
  }
  return out;
}

/** Nạp file .env vào process.env, KHÔNG ghi đè biến đã có sẵn. Trả về đường dẫn đã nạp hoặc null. */
function loadEnvFile(file) {
  if (!file || !fs.existsSync(file)) return null;
  const values = parseEnv(fs.readFileSync(file, 'utf8'));
  for (const [k, v] of Object.entries(values)) {
    if (process.env[k] === undefined) process.env[k] = v;
  }
  return file;
}

const ENV_FILE = process.env.ENV_FILE ? path.resolve(process.env.ENV_FILE) : path.join(__dirname, '.env');
const loadedEnvFile = loadEnvFile(ENV_FILE);

// ---------------------------------------------------------------- helpers đọc biến
const env = (key, fallback) => {
  const v = process.env[key];
  return v === undefined || v === '' ? fallback : v;
};
const num = (key, fallback) => {
  const v = Number(env(key, fallback));
  return Number.isFinite(v) ? v : fallback;
};
const bool = (key, fallback) => {
  const v = env(key, undefined);
  if (v === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());
};
const list = (key) => String(env(key, '')).split(',').map((s) => s.trim()).filter(Boolean);

const isProduction = env('NODE_ENV', 'development') === 'production';

// Khu vực chấm công (tuỳ chọn): OFFICE_LAT, OFFICE_LNG, OFFICE_RADIUS_M
const officeLat = Number(env('OFFICE_LAT', NaN));
const officeLng = Number(env('OFFICE_LNG', NaN));
const geofence = Number.isFinite(officeLat) && Number.isFinite(officeLng)
  ? { lat: officeLat, lng: officeLng, radiusM: num('OFFICE_RADIUS_M', 300) }
  : null;

const trustProxyRaw = env('TRUST_PROXY', 'loopback');
const trustProxy = ['true', 'false'].includes(trustProxyRaw) ? trustProxyRaw === 'true'
  : /^\d+$/.test(trustProxyRaw) ? Number(trustProxyRaw) : trustProxyRaw;

const config = {
  envFile: loadedEnvFile,
  nodeEnv: env('NODE_ENV', 'development'),
  isProduction,
  port: num('PORT', 8080),
  host: env('HOST', '0.0.0.0'),
  trustProxy,
  corsOrigins: list('CORS_ORIGINS'),
  timezone: env('APP_TZ', 'Asia/Ho_Chi_Minh'),

  db: {
    connectionString: env('DATABASE_URL', undefined),
    host: env('PGHOST', 'localhost'),
    port: num('PGPORT', 5432),
    database: env('PGDATABASE', 'xppower_db'),
    user: env('PGUSER', 'postgres'),
    password: env('PGPASSWORD', '123'),
    ssl: bool('PGSSL', false),
    max: num('PGPOOL_MAX', 10),
  },

  auth: {
    secret: env('JWT_SECRET', ''),
    sessionTtlHours: num('SESSION_TTL_HOURS', 12),
    rememberTtlDays: num('REMEMBER_TTL_DAYS', 7),
    minPasswordLength: num('MIN_PASSWORD_LENGTH', 6),
  },

  uploads: {
    dir: path.resolve(__dirname, env('UPLOAD_DIR', 'uploads')),
    maxImageMb: num('MAX_IMAGE_MB', 5),
  },

  frontend: {
    serve: bool('SERVE_FRONTEND', true),
    distDir: path.resolve(__dirname, env('FRONTEND_DIST', '../xppower_frontend/dist')),
  },

  webauthn: {
    rpName: env('WEBAUTHN_RP_NAME', 'XP Power Asset Management'),
    rpId: env('WEBAUTHN_RP_ID', ''), // để trống = tự lấy theo tên miền đang mở web
    origins: list('WEBAUTHN_ORIGINS'), // để trống = chấp nhận origin trùng Host của request
  },

  attendance: {
    minIntervalSec: num('ATTENDANCE_MIN_INTERVAL_SEC', 60),
    geofence,
  },

  seed: {
    sampleData: bool('SEED_SAMPLE_DATA', true),
    password: env('SEED_PASSWORD', '123456'),
    admins: num('SEED_ADMINS', 3),
  },
};

/** Kiểm tra cấu hình. Trả về { errors, warnings } để server.js quyết định dừng hay chạy tiếp. */
function validateConfig(c = config) {
  const errors = [];
  const warnings = [];
  if (!c.auth.secret) {
    (c.isProduction ? errors : warnings).push(
      'Chưa đặt JWT_SECRET: mỗi lần restart server mọi người sẽ bị đăng xuất. Chạy "npm run init-env" để tạo khoá.');
  } else if (c.auth.secret.length < 32) {
    (c.isProduction ? errors : warnings).push('JWT_SECRET quá ngắn (cần tối thiểu 32 ký tự).');
  }
  if (!c.db.connectionString && c.db.password === '123') {
    (c.isProduction ? errors : warnings).push('PGPASSWORD đang là mật khẩu mặc định "123".');
  }
  if (c.isProduction && c.seed.password === '123456') {
    warnings.push('SEED_PASSWORD đang là "123456" — chỉ dùng để test, đổi trước khi chạy "npm run seed".');
  }
  if (c.isProduction && c.corsOrigins.length === 0) {
    warnings.push('CORS_ORIGINS đang để trống (cho phép mọi origin). Nên liệt kê domain thật khi đưa lên internet.');
  }
  if (c.auth.sessionTtlHours <= 0 || c.auth.rememberTtlDays <= 0) errors.push('SESSION_TTL_HOURS / REMEMBER_TTL_DAYS phải > 0.');
  if (c.port <= 0 || c.port > 65535) errors.push(`PORT không hợp lệ: ${c.port}`);
  try { new Intl.DateTimeFormat('en-CA', { timeZone: c.timezone }); } catch { errors.push(`APP_TZ không hợp lệ: ${c.timezone}`); }
  return { errors, warnings };
}

/** Tóm tắt cấu hình để in khi khởi động (không in mật khẩu / khoá bí mật). */
function describeConfig(c = config) {
  const db = c.db.connectionString ? 'DATABASE_URL' : `${c.db.user}@${c.db.host}:${c.db.port}/${c.db.database}`;
  return [
    `env file   : ${c.envFile || '(không có .env — dùng biến môi trường/mặc định)'}`,
    `NODE_ENV   : ${c.nodeEnv}`,
    `database   : ${db}${c.db.ssl ? ' (SSL)' : ''}`,
    `timezone   : ${c.timezone}`,
    `CORS       : ${c.corsOrigins.length ? c.corsOrigins.join(', ') : '(mọi origin)'}`,
    `chấm công  : ${c.attendance.geofence ? `giới hạn ${c.attendance.geofence.radiusM}m quanh văn phòng` : 'không giới hạn vị trí'}`,
  ].join('\n   ');
}

module.exports = { config, validateConfig, describeConfig, parseEnv, loadEnvFile };
