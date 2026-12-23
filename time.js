const { getConfig } = require("./config");

function partsAt(date = new Date()) {
  const timezone = process.env.TIMEZONE || "Africa/Cairo";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  const out = {};
  for (const p of parts) if (p.type !== "literal") out[p.type] = p.value;
  return out;
}

function localDateTime(date = new Date()) {
  const p = partsAt(date);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

function localDate(date = new Date()) {
  const p = partsAt(date);
  return `${p.year}-${p.month}-${p.day}`;
}

function localMinute(date = new Date()) {
  const p = partsAt(date);
  return `${p.hour}:${p.minute}`;
}

function addDays(dateString, amount) {
  const [y, m, d] = dateString.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + amount, 12));
  return date.toISOString().slice(0, 10);
}

function dayNumber(startDate, currentDate = localDate()) {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [cy, cm, cd] = currentDate.split("-").map(Number);
  const start = Date.UTC(sy, sm - 1, sd);
  const current = Date.UTC(cy, cm - 1, cd);
  return Math.floor((current - start) / 86400000) + 1;
}

function isDue(targetDate, targetTime, now = new Date(), graceMinutes = 20) {
  const current = localDateTime(now).slice(0, 16);
  const target = `${targetDate} ${targetTime}`;
  const diff = Date.parse(`${current.replace(" ", "T")}:00Z`) -
               Date.parse(`${target.replace(" ", "T")}:00Z`);
  return diff >= 0 && diff <= graceMinutes * 60000;
}

module.exports = { partsAt, localDateTime, localDate, localMinute, addDays, dayNumber, isDue };
