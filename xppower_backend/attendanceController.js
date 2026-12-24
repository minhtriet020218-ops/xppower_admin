// xppower_backend/attendanceController.js
// Chấm công bằng vân tay / FaceID / Windows Hello qua chuẩn WebAuthn (passkey).
//
// Luồng:
//  1. Đăng ký thiết bị:  POST /attendance/passkey/register/options -> trình duyệt quét vân tay -> /register/verify
//  2. Chấm công:          POST /attendance/punch/options -> quét vân tay -> /punch/verify (ghi attendance_logs)
// Vân tay KHÔNG bao giờ rời khỏi điện thoại; server chỉ lưu khoá công khai của thiết bị.
// WebAuthn chỉ chạy trên HTTPS hoặc http://localhost.
const {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} = require('@simplewebauthn/server');
const { isoBase64URL, isoUint8Array } = require('@simplewebauthn/server/helpers');
const pool = require('./db');
const { config } = require('./config');
const { logAudit } = require('./audit');
const { TZ } = require('./timeUtils');

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const MAX_PASSKEYS_PER_USER = 5;

// ---------------------------------------------------------------- challenge (RAM, 1 tiến trình)
const challenges = new Map(); // `${type}:${username}` -> { challenge, origin, rpID, expires }
const sweep = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of challenges) if (v.expires <= now) challenges.delete(k);
}, 60_000);
sweep.unref();

function takeChallenge(type, username) {
  const key = `${type}:${username}`;
  const c = challenges.get(key);
  challenges.delete(key); // mỗi challenge chỉ dùng 1 lần
  return c && c.expires > Date.now() ? c : null;
}

// ---------------------------------------------------------------- xác định origin / RP ID
/**
 * Origin hợp lệ:
 *  - Có cấu hình WEBAUTHN_ORIGINS: chỉ các origin đó (hoặc CORS_ORIGINS).
 *  - Không cấu hình: origin trình duyệt gửi lên phải cùng host với request (chạy qua proxy Vite / cloudflared vẫn đúng).
 * RP ID = WEBAUTHN_RP_ID hoặc hostname của origin.
 */
function resolveRelyingParty(req) {
  const origin = req.get('origin');
  if (!origin) return { error: 'Thiếu Origin. Hãy mở trang web bằng trình duyệt để chấm công.' };
  let url;
  try { url = new URL(origin); } catch { return { error: 'Origin không hợp lệ.' }; }

  const allowList = [...config.webauthn.origins, ...config.corsOrigins];
  // Express 5: req.host gồm cả cổng và tự dùng X-Forwarded-Host khi request đến từ proxy tin cậy (TRUST_PROXY)
  const host = req.host;
  const allowed = config.webauthn.origins.length ? allowList.includes(origin) : (allowList.includes(origin) || url.host === host);
  if (!allowed) return { error: `Origin ${origin} không được phép chấm công. Cấu hình WEBAUTHN_ORIGINS trong .env.` };

  const isLocal = url.hostname === 'localhost' || url.hostname.endsWith('.localhost');
  if (url.protocol !== 'https:' && !isLocal) {
    return { error: 'Vân tay chỉ hoạt động trên HTTPS (hoặc http://localhost). Hãy mở web qua địa chỉ https://...' };
  }
  const rpID = config.webauthn.rpId || url.hostname;
  return { origin, rpID };
}

// ---------------------------------------------------------------- tiện ích
async function getPasskeys(username, db = pool) {
  const { rows } = await db.query(
    `SELECT id, credential_id, public_key, counter, transports, device_label, created_at, last_used_at
       FROM passkey_credentials WHERE username = $1 ORDER BY created_at`,
    [username],
  );
  return rows;
}

async function todayPunches(username, db = pool) {
  const { rows } = await db.query(
    `SELECT punched_at, method, to_char(punched_at AT TIME ZONE $1, 'HH24:MI') AS time
       FROM attendance_logs
      WHERE username = $2 AND (punched_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date
      ORDER BY punched_at`,
    [TZ, username],
  );
  return rows;
}

const summarizeToday = (punches) => ({
  punches: punches.map((p) => ({ time: p.time, method: p.method })),
  checkIn: punches[0]?.time ?? null,
  checkOut: punches.length > 1 ? punches[punches.length - 1].time : null,
});

/** Khoảng cách 2 toạ độ (mét) */
function distanceM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function readLocation(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lat = Number(raw.latitude);
  const lng = Number(raw.longitude);
  const acc = Number(raw.accuracy);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { latitude: lat, longitude: lng, accuracy: Number.isFinite(acc) && acc >= 0 ? acc : null };
}

const fail = (res, status, message) => res.status(status).json({ message });

/** Lỗi do thư viện báo (sai origin, sai challenge...) thì trả nguyên văn; lỗi lập trình (TypeError...) thì ẩn chi tiết. */
const verifyErrorText = (err) => (err instanceof TypeError || err instanceof RangeError
  ? 'dữ liệu từ trình duyệt không hợp lệ' : err.message);

// ---------------------------------------------------------------- API
// GET /api/v1/attendance/status
exports.getStatus = async (req, res, next) => {
  try {
    const [keys, punches] = await Promise.all([getPasskeys(req.user.username), todayPunches(req.user.username)]);
    const g = config.attendance.geofence;
    res.json({
      registered: keys.length > 0,
      passkeys: keys.map((k) => ({
        id: String(k.id),
        deviceLabel: k.device_label || 'Thiết bị',
        createdAt: new Date(k.created_at).toISOString(),
        lastUsedAt: k.last_used_at ? new Date(k.last_used_at).toISOString() : null,
      })),
      maxPasskeys: MAX_PASSKEYS_PER_USER,
      today: summarizeToday(punches),
      geofence: g ? { enabled: true, radiusM: g.radiusM } : { enabled: false },
    });
  } catch (err) { next(err); }
};

// POST /api/v1/attendance/passkey/register/options { deviceLabel? }
exports.registerOptions = async (req, res, next) => {
  const rp = resolveRelyingParty(req);
  if (rp.error) return fail(res, 400, rp.error);
  try {
    const keys = await getPasskeys(req.user.username);
    if (keys.length >= MAX_PASSKEYS_PER_USER) {
      return fail(res, 409, `Mỗi tài khoản tối đa ${MAX_PASSKEYS_PER_USER} thiết bị. Xoá bớt thiết bị cũ trước.`);
    }
    const options = await generateRegistrationOptions({
      rpName: config.webauthn.rpName,
      rpID: rp.rpID,
      userName: req.user.username,
      userDisplayName: req.user.fullName || req.user.username,
      userID: isoUint8Array.fromUTF8String(req.user.username),
      attestationType: 'none',
      excludeCredentials: keys.map((k) => ({ id: k.credential_id, transports: k.transports || undefined })),
      authenticatorSelection: {
        authenticatorAttachment: 'platform', // cảm biến vân tay / FaceID của chính thiết bị
        residentKey: 'preferred',
        userVerification: 'required',
      },
      timeout: 60_000,
    });
    challenges.set(`reg:${req.user.username}`, { challenge: options.challenge, ...rp, expires: Date.now() + CHALLENGE_TTL_MS });
    res.json(options);
  } catch (err) { next(err); }
};

// POST /api/v1/attendance/passkey/register/verify { response, deviceLabel? }
exports.registerVerify = async (req, res, next) => {
  const { response, deviceLabel } = req.body || {};
  const pending = takeChallenge('reg', req.user.username);
  if (!pending) return fail(res, 400, 'Phiên đăng ký đã hết hạn. Vui lòng thử lại.');
  if (!response || typeof response !== 'object') return fail(res, 400, 'Thiếu dữ liệu xác thực.');

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: pending.challenge,
      expectedOrigin: pending.origin,
      expectedRPID: pending.rpID,
      requireUserVerification: true,
    });
  } catch (err) {
    console.warn('WebAuthn register:', err.message);
    return fail(res, 400, `Không xác thực được thiết bị: ${verifyErrorText(err)}`);
  }
  if (!verification.verified) return fail(res, 400, 'Xác thực thiết bị thất bại.');

  const { credential } = verification.registrationInfo;
  const label = (typeof deviceLabel === 'string' && deviceLabel.trim().slice(0, 100))
    || (String(req.get('user-agent') || '').match(/iPhone|iPad|Android|Windows|Macintosh|Linux/)?.[0] ?? 'Thiết bị');
  try {
    await pool.query(
      `INSERT INTO passkey_credentials (username, credential_id, public_key, counter, transports, device_label)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [req.user.username, credential.id, isoBase64URL.fromBuffer(credential.publicKey), credential.counter,
        credential.transports || null, label],
    );
    logAudit(pool, req, { action: 'passkey_register', entity: 'attendance', entityId: req.user.username, summary: `Đăng ký vân tay trên ${label}` });
    res.status(201).json({ verified: true, deviceLabel: label });
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, 'Thiết bị này đã được đăng ký.');
    next(err);
  }
};

// POST /api/v1/attendance/punch/options
exports.punchOptions = async (req, res, next) => {
  const rp = resolveRelyingParty(req);
  if (rp.error) return fail(res, 400, rp.error);
  try {
    const keys = await getPasskeys(req.user.username);
    if (keys.length === 0) return fail(res, 409, 'Bạn chưa đăng ký vân tay trên thiết bị nào.');
    const options = await generateAuthenticationOptions({
      rpID: rp.rpID,
      allowCredentials: keys.map((k) => ({ id: k.credential_id, transports: k.transports || undefined })),
      userVerification: 'required',
      timeout: 60_000,
    });
    challenges.set(`auth:${req.user.username}`, { challenge: options.challenge, ...rp, expires: Date.now() + CHALLENGE_TTL_MS });
    res.json(options);
  } catch (err) { next(err); }
};

// POST /api/v1/attendance/punch/verify { response, location?: { latitude, longitude, accuracy } }
exports.punchVerify = async (req, res, next) => {
  const { response } = req.body || {};
  const location = readLocation(req.body?.location);
  const pending = takeChallenge('auth', req.user.username);
  if (!pending) return fail(res, 400, 'Phiên chấm công đã hết hạn. Vui lòng bấm chấm công lại.');
  if (!response || typeof response.id !== 'string') return fail(res, 400, 'Thiếu dữ liệu xác thực.');

  // Giới hạn vị trí (nếu cấu hình OFFICE_LAT/OFFICE_LNG trong .env)
  const g = config.attendance.geofence;
  if (g) {
    if (!location) return fail(res, 400, 'Cần cho phép truy cập vị trí để chấm công.');
    const dist = distanceM(location.latitude, location.longitude, g.lat, g.lng);
    const tolerance = Math.min(location.accuracy ?? 0, 100); // bù sai số GPS, tối đa 100m
    if (dist > g.radiusM + tolerance) {
      return fail(res, 403, `Bạn đang ở ngoài khu vực chấm công (cách văn phòng khoảng ${Math.round(dist)}m).`);
    }
  }

  try {
    const result = await pool.withTransaction(async (db) => {
      const { rows } = await db.query(
        `SELECT id, credential_id, public_key, counter, transports, device_label FROM passkey_credentials
          WHERE username = $1 AND credential_id = $2 FOR UPDATE`,
        [req.user.username, response.id],
      );
      const key = rows[0];
      if (!key) return { status: 400, message: 'Thiết bị này chưa được đăng ký cho tài khoản của bạn.' };

      let verification;
      try {
        verification = await verifyAuthenticationResponse({
          response,
          expectedChallenge: pending.challenge,
          expectedOrigin: pending.origin,
          expectedRPID: pending.rpID,
          credential: {
            id: key.credential_id,
            publicKey: isoBase64URL.toBuffer(key.public_key),
            counter: Number(key.counter),
            transports: key.transports || undefined,
          },
          requireUserVerification: true,
        });
      } catch (err) {
        console.warn('WebAuthn punch:', err.message);
        return { status: 400, message: `Xác thực vân tay thất bại: ${verifyErrorText(err)}` };
      }
      if (!verification.verified) return { status: 400, message: 'Xác thực vân tay thất bại.' };

      // Khoá theo user để 2 lần bấm liền nhau không tạo 2 bản ghi
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`punch:${req.user.username}`]);
      const last = await db.query(
        `SELECT punched_at, to_char(punched_at AT TIME ZONE $2, 'HH24:MI') AS time FROM attendance_logs
          WHERE username = $1 ORDER BY punched_at DESC LIMIT 1`,
        [req.user.username, TZ],
      );
      const minGap = config.attendance.minIntervalSec * 1000;
      if (last.rows[0] && Date.now() - new Date(last.rows[0].punched_at).getTime() < minGap) {
        return { status: 429, message: `Bạn vừa chấm công lúc ${last.rows[0].time}. Vui lòng đợi ${config.attendance.minIntervalSec} giây.` };
      }

      await db.query(
        'UPDATE passkey_credentials SET counter = $1, last_used_at = now() WHERE id = $2',
        [verification.authenticationInfo.newCounter, key.id],
      );
      const { rows: [punch] } = await db.query(
        `INSERT INTO attendance_logs (username, method, latitude, longitude, accuracy_m, ip, user_agent)
         VALUES ($1, 'passkey', $2, $3, $4, $5, $6)
         RETURNING punched_at, to_char(punched_at AT TIME ZONE $7, 'HH24:MI') AS time`,
        [req.user.username, location?.latitude ?? null, location?.longitude ?? null, location?.accuracy ?? null,
          req.ip, String(req.get('user-agent') || '').slice(0, 500), TZ],
      );
      const punches = await todayPunches(req.user.username, db);
      return { ok: true, punch, punches, device: key.device_label };
    });

    if (!result.ok) return fail(res, result.status, result.message);
    const today = summarizeToday(result.punches);
    res.status(201).json({
      punchedAt: new Date(result.punch.punched_at).toISOString(),
      time: result.punch.time,
      type: result.punches.length === 1 ? 'in' : 'out',
      device: result.device,
      today,
    });
  } catch (err) { next(err); }
};

// DELETE /api/v1/attendance/my-passkeys/:id — tự xoá 1 thiết bị của mình
exports.removeMyPasskey = async (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return fail(res, 400, 'ID không hợp lệ.');
  try {
    const { rows } = await pool.query(
      'DELETE FROM passkey_credentials WHERE id = $1 AND username = $2 RETURNING device_label',
      [req.params.id, req.user.username],
    );
    if (!rows[0]) return fail(res, 404, 'Không tìm thấy thiết bị.');
    logAudit(pool, req, { action: 'passkey_remove', entity: 'attendance', entityId: req.user.username, summary: `Xoá vân tay trên ${rows[0].device_label}` });
    res.json({ message: 'Đã xoá thiết bị.' });
  } catch (err) { next(err); }
};

// DELETE /api/v1/attendance/passkeys/:username — ADMIN xoá toàn bộ vân tay của 1 user (đổi điện thoại, mất máy...)
exports.resetPasskeys = async (req, res, next) => {
  const username = String(req.params.username || '').trim();
  if (!username) return fail(res, 400, 'Thiếu tên đăng nhập.');
  try {
    const { rowCount } = await pool.query('DELETE FROM passkey_credentials WHERE username = $1', [username]);
    logAudit(pool, req, { action: 'passkey_reset', entity: 'attendance', entityId: username, summary: `Xoá ${rowCount} thiết bị vân tay của ${username}` });
    res.json({ message: `Đã xoá ${rowCount} thiết bị vân tay của ${username}.`, removed: rowCount });
  } catch (err) { next(err); }
};

exports._test = { resolveRelyingParty, distanceM, readLocation, challenges };
