// xppower_backend/timeUtils.js — ngày giờ theo múi giờ công ty (APP_TZ)
const { config } = require('./config');

const TZ = config.timezone;

/** Ngày + số phút trong ngày hiện tại theo múi giờ công ty */
function nowInTz(date = new Date(), tz = TZ) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Ngày hôm nay theo múi giờ công ty, dạng YYYY-MM-DD */
const todayKey = () => nowInTz().date;

const isDateKey = (s) =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

const isMonthKey = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

const dayDiff = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

const addDays = (key, n) => new Date(Date.parse(`${key}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** "07:30" -> 450; giá trị sai -> null */
const minutesOf = (hhmm) => {
  const m = typeof hhmm === 'string' && hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
};

const fmtMinutes = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Thứ hai của tuần chứa ngày key */
const mondayOf = (key) => {
  const dow = new Date(`${key}T00:00:00Z`).getUTCDay(); // 0 = CN
  return addDays(key, -((dow + 6) % 7));
};

module.exports = { TZ, nowInTz, todayKey, isDateKey, isMonthKey, dayDiff, addDays, minutesOf, fmtMinutes, mondayOf };
