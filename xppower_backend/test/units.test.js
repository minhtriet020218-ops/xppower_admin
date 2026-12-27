// npm test — kiểm tra các hàm thuần (không cần PostgreSQL)
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ENV_FILE = '/nonexistent/.env'; // không đọc .env thật khi test
const { parseEnv, validateConfig, config } = require('../config');
const { checkDeadline } = require('../mealRules');
const { dayDiff, addDays, mondayOf, minutesOf, isDateKey, nowInTz } = require('../timeUtils');
const { normalizeShift } = require('../constants');
const { _test: staff } = require('../staffController');
const { _test: hrm } = require('../hrmController');
const { _test: att } = require('../attendanceController');
const { _test: assets } = require('../assetController');
const { signToken, verifyToken, hashPassword, verifyPassword, canView, canEdit, normalizePermissions } = require('../authToken');

test('parseEnv: giá trị, nháy, chú thích, export, BOM', () => {
  const env = parseEnv('﻿# chú thích\nA=1\nexport B="hai ba"\nC=\'x # y\'\nD=val # cuối dòng\nE=\n bad line\nF=a=b');
  assert.deepEqual(env, { A: '1', B: 'hai ba', C: 'x # y', D: 'val', E: '', F: 'a=b' });
});

test('validateConfig: production bắt buộc JWT_SECRET', () => {
  const c = structuredClone({ ...config, isProduction: true, auth: { ...config.auth, secret: '' } });
  assert.ok(validateConfig(c).errors.some((e) => e.includes('JWT_SECRET')));
  const ok = structuredClone({ ...config, isProduction: false, auth: { ...config.auth, secret: 'x'.repeat(40) }, db: { ...config.db, password: 'strong' } });
  assert.equal(validateConfig(ok).errors.length, 0);
});

test('token: ký, xác minh, hết hạn, sửa chữ ký', () => {
  const { token } = signToken({ username: 'u1', role: 'USER', token_version: 3 });
  const claims = verifyToken(token);
  assert.equal(claims.username, 'u1');
  assert.equal(claims.version, 3);
  assert.equal(verifyToken(`${token}x`), null);
  assert.equal(verifyToken('a.b.c'), null);
  const remember = signToken({ username: 'u1', role: 'USER' }, { remember: true });
  assert.ok(Date.parse(remember.expiresAt) > Date.now() + 24 * 3600 * 1000);
});

test('mật khẩu: scrypt + mật khẩu cũ chưa băm', async () => {
  const h = await hashPassword('Abc@123');
  assert.ok(await verifyPassword(h, 'Abc@123'));
  assert.equal(await verifyPassword(h, 'sai'), false);
  assert.ok(await verifyPassword('plain', 'plain'));
  assert.equal(await verifyPassword(undefined, 'x'), false);
});

test('phân quyền: USER chỉ xem tab được cấp, không sửa được trang nào ngoài Trang cá nhân; ADMIN toàn quyền', () => {
  const u = { role: 'USER', permissions: [
    { tabName: 'Canteen', permission: 'Không được phép' },
    { tabName: 'HRM', permission: 'View + Edit' },
    { tabName: 'Quản lý tài sản', permission: 'View only' },
    { tabName: 'Production', permission: 'giá trị lạ' },
  ] };
  assert.equal(canView(u, 'Canteen'), false);
  assert.equal(canView(u, 'HRM'), true);
  assert.equal(canEdit(u, 'HRM'), false);
  assert.equal(canView(u, 'Quản lý tài sản'), true);
  assert.equal(canEdit(u, 'Quản lý tài sản'), false);
  assert.equal(canView(u, 'Production'), false, 'giá trị lạ = Không được phép');
  assert.equal(canView(u, 'Trang chủ'), false, 'tab thiếu = Không được phép');
  assert.equal(canView(u, 'Trang cá nhân'), true);
  assert.equal(canView(null, 'Trang cá nhân'), false);

  // Tài khoản mới không có ma trận: chỉ Trang cá nhân
  const fresh = { role: 'USER', permissions: [] };
  for (const t of ['Trang chủ', 'Quản lý tài sản', 'Cài đặt', 'HRM', 'Production', 'Canteen']) assert.equal(canView(fresh, t), false, t);
  assert.equal(canView(fresh, 'Trang cá nhân'), true);
  // Đặt Trang cá nhân "Không được phép" cũng không khoá được
  assert.equal(canView({ role: 'USER', permissions: [{ tabName: 'Trang cá nhân', permission: 'Không được phép' }] }, 'Trang cá nhân'), true);

  const admin = { role: 'ADMIN', permissions: u.permissions };
  assert.equal(canView(admin, 'Canteen'), true);
  assert.equal(canEdit(admin, 'HRM'), true);

  const norm = normalizePermissions([{ tabName: 'HRM', permission: 'View only' }, { tabName: 'Lạ', permission: 'View + Edit' }]);
  assert.equal(norm.length, 7);
  assert.deepEqual(norm.find((p) => p.tabName === 'HRM'), { tabName: 'HRM', permission: 'View only' });
  assert.deepEqual(norm.find((p) => p.tabName === 'Trang cá nhân'), { tabName: 'Trang cá nhân', permission: 'View + Edit' });
  assert.ok(!norm.some((p) => p.tabName === 'Lạ'));
  assert.deepEqual(normalizePermissions(null).filter((p) => p.permission !== 'Không được phép').map((p) => p.tabName), ['Trang cá nhân']);
});

test('ngày giờ', () => {
  assert.equal(dayDiff('2026-12-30', '2027-01-02'), 3);
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(mondayOf('2026-12-20'), '2026-12-14'); // CN -> thứ 2 trước đó
  assert.equal(mondayOf('2026-12-14'), '2026-12-14');
  assert.equal(minutesOf('07:30'), 450);
  assert.equal(minutesOf('24:00'), null);
  assert.ok(isDateKey('2024-02-29'));
  assert.equal(isDateKey('2026-02-30'), false);
  assert.match(nowInTz(new Date('2026-12-16T01:00:00Z'), 'Asia/Ho_Chi_Minh').date, /^2026-12-16$/);
  assert.equal(nowInTz(new Date('2026-12-16T01:00:00Z'), 'Asia/Ho_Chi_Minh').minutes, 8 * 60);
});

test('hạn chót đặt cơm', () => {
  const deadlines = { 'Ca 1': { start: 360, hours: 2 }, 'Ca 3': { start: 1320, hours: 2 }, 'ca HC': { start: 480, hours: 10 } };
  const now = { date: '2026-12-16', minutes: 5 * 60 }; // 05:00
  assert.equal(checkDeadline(deadlines, '2026-12-16', 'Ca 1', now).late, true); // hạn 04:00
  assert.equal(checkDeadline(deadlines, '2026-12-16', 'Ca 3', now).late, false); // hạn 20:00
  assert.equal(checkDeadline(deadlines, '2026-12-17', 'Ca 1', now).late, false);
  const hc = checkDeadline(deadlines, '2026-12-17', 'ca HC', { date: '2026-12-16', minutes: 23 * 60 });
  assert.equal(hc.late, true); // hạn 22:00 hôm trước
  assert.equal(hc.deadlineDate, '2026-12-16');
  assert.equal(hc.deadlineTime, '22:00');
  assert.equal(checkDeadline(deadlines, '2026-12-16', 'Không có', now).late, false);
});

test('ca cũ được quy đổi', () => {
  assert.equal(normalizeShift('Ca 1 (Sáng)'), 'Ca 1');
  assert.equal(normalizeShift('ca HC'), 'ca HC');
  assert.equal(normalizeShift(null), '');
});

test('chấm công 1 lần/ngày: vào hay ra', () => {
  const times = { 'Ca 2': { start: 840, end: 1320 } };
  assert.equal(hrm.classifySinglePunch(835, 'Ca 2', times), 'forgotOut'); // 13:55 gần giờ vào ca 2
  assert.equal(hrm.classifySinglePunch(1325, 'Ca 2', times), 'forgotIn');
  assert.equal(hrm.classifySinglePunch(480, null, times), 'forgotOut');
  assert.equal(hrm.classifySinglePunch(1000, 'không rõ', times), 'forgotIn');
});

test('ngày vào làm DD/MM/YYYY -> YYYY-MM-DD', () => {
  assert.equal(staff.normalizeDate('5/3/2025'), '2025-03-05');
  assert.equal(staff.normalizeDate('2025-03-05'), '2025-03-05');
});

test('WebAuthn: origin / RP ID / vị trí', () => {
  const req = (origin, host) => ({ get: (h) => (h === 'origin' ? origin : undefined), host });
  assert.deepEqual(att.resolveRelyingParty(req('https://a.com', 'a.com')), { origin: 'https://a.com', rpID: 'a.com' });
  assert.deepEqual(att.resolveRelyingParty(req('http://localhost:5173', 'localhost:5173')), { origin: 'http://localhost:5173', rpID: 'localhost' });
  assert.ok(att.resolveRelyingParty(req('https://evil.com', 'a.com')).error);
  assert.ok(att.resolveRelyingParty(req('http://192.168.1.5:8080', '192.168.1.5:8080')).error.includes('HTTPS'));
  assert.ok(att.resolveRelyingParty(req(undefined, 'a.com')).error);
  assert.ok(Math.abs(att.distanceM(10.762622, 106.660172, 10.762622, 106.661172) - 109) < 2);
  assert.equal(att.readLocation({ latitude: 'x', longitude: 1 }), null);
});

test('tài sản: trạng thái & id', () => {
  assert.equal(assets.normalizeStatus(''), 'In Stock');
  assert.equal(assets.normalizeStatus('In Use'), 'In Use');
  assert.equal(assets.normalizeStatus('lạ'), 'Không xác định');
  assert.deepEqual(assets.toIds(['1', 2, 'x', '1']), [1, 2]);
});
