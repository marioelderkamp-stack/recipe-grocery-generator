// Every date in the app is a plain calendar day, written "YYYY-MM-DD". The arithmetic runs on UTC
// midnights, so neither the phone's time zone nor a daylight-saving switch can shift a day.

const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
export const DAY_NAMES = ["zo", "ma", "di", "wo", "do", "vr", "za"];
export const DAY_NAMES_FULL = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];

const pad = (n) => String(n).padStart(2, "0");
const toUtc = (key) => new Date(`${key}T00:00:00Z`);

// The calendar day on the phone's own clock.
export const todayKey = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export function addDays(key, days) {
  const date = toUtc(key);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// 0 = zondag … 6 = zaterdag. Weeks run from Sunday to Saturday.
export const weekdayOf = (key) => toUtc(key).getUTCDay();
export const weekStartOf = (key) => addDays(key, -weekdayOf(key));
export const weekDays = (weekStart) => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

export const dayOfMonth = (key) => Number(key.slice(8));
export const formatDay = (key) => `${dayOfMonth(key)} ${MONTHS[Number(key.slice(5, 7)) - 1]}`;
