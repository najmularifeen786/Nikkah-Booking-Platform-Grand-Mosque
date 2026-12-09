export const BUSINESS_TIMEZONE = 'Asia/Karachi';
export const SLOT_DURATION_MINUTES = 30;
export const MIN_ADVANCE_DAYS = 15;

const karachiDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

export function getKarachiDate(now = new Date()) {
  return karachiDateFormatter.format(now);
}

export function addCalendarDays(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function getEarliestBookableDate(now = new Date()) {
  return addCalendarDays(getKarachiDate(now), MIN_ADVANCE_DAYS);
}

export function isDateWithinAdvanceRule(isoDate, now = new Date()) {
  return isValidIsoDate(isoDate) && isoDate >= getEarliestBookableDate(now);
}

export function minutesAfterMidnight(time) {
  if (!/^\d{2}:\d{2}$/.test(time || '')) return NaN;
  const [hours, minutes] = time.split(':').map(Number);
  if (hours > 23 || minutes > 59) return NaN;
  return hours * 60 + minutes;
}

export function formatTime(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function getWeekdayForDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function buildSlots(intervals) {
  const slots = [];
  for (const interval of [...intervals].sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    const start = minutesAfterMidnight(interval.startTime);
    const end = minutesAfterMidnight(interval.endTime);
    for (let cursor = start; cursor + SLOT_DURATION_MINUTES <= end; cursor += SLOT_DURATION_MINUTES) {
      slots.push({
        startTime: formatTime(cursor),
        endTime: formatTime(cursor + SLOT_DURATION_MINUTES)
      });
    }
  }
  return slots;
}
