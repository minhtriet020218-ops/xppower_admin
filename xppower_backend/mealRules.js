// xppower_backend/mealRules.js — hạn chót đặt cơm theo ca (cấu hình ở trang Quản lý Canteen)
const pool = require('./db');
const { nowInTz, dayDiff, minutesOf, fmtMinutes, addDays } = require('./timeUtils');

/** { 'Ca 1': { start: 360, hours: 2 }, ... } */
async function loadDeadlines(db = pool) {
  const { rows } = await db.query('SELECT shift_name, start_time, deadline_hours FROM canteen_deadlines');
  const map = {};
  for (const r of rows) {
    const start = minutesOf(r.start_time);
    if (start !== null) map[r.shift_name] = { start, hours: Number(r.deadline_hours) || 0 };
  }
  return map;
}

/**
 * Hạn chót đặt/huỷ suất ăn (date, shift) = giờ bắt đầu ca - deadline_hours.
 * Trả về { late, deadlineDate, deadlineTime } — late = true nếu đã quá hạn.
 */
function checkDeadline(deadlines, date, shift, now = nowInTz()) {
  const d = deadlines[shift];
  if (!d) return { late: false };
  const deadlineMin = dayDiff(now.date, date) * 1440 + d.start - d.hours * 60; // phút tính từ 00:00 hôm nay
  const dayOffset = Math.floor((d.start - d.hours * 60) / 1440);
  const inDay = ((d.start - d.hours * 60) % 1440 + 1440) % 1440;
  return {
    late: now.minutes > deadlineMin,
    deadlineDate: addDays(date, dayOffset),
    deadlineTime: fmtMinutes(inDay),
  };
}

module.exports = { loadDeadlines, checkDeadline };
