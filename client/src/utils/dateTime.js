import { DateTime } from 'luxon';

export const BUSINESS_TIMEZONE = 'Asia/Karachi';

export function getKarachiNow() {
  return DateTime.now().setZone(BUSINESS_TIMEZONE);
}

export function getEarliestAllowedDate(minAdvanceDays = 15) {
  return getKarachiNow().startOf('day').plus({ days: minAdvanceDays }).toISODate();
}

export function isDateWithinAdvanceRule(isoDate, minAdvanceDays = 15) {
  if (!isoDate) return false;
  const target = DateTime.fromISO(isoDate, { zone: BUSINESS_TIMEZONE }).startOf('day');
  const earliest = getKarachiNow().startOf('day').plus({ days: minAdvanceDays });
  return target >= earliest;
}

export function formatKarachiDateTime(utcIso) {
  if (!utcIso) return '—';
  return DateTime.fromISO(utcIso, { zone: 'utc' })
    .setZone(BUSINESS_TIMEZONE)
    .toFormat('dd LLL yyyy, hh:mm a');
}

export function formatKarachiDate(isoDate) {
  if (!isoDate) return '—';
  return DateTime.fromISO(isoDate, { zone: BUSINESS_TIMEZONE }).toFormat('cccc, dd LLL yyyy');
}

export function getRemainingCountdown(deadlineIso) {
  if (!deadlineIso) return null;
  const diff = DateTime.fromISO(deadlineIso, { zone: 'utc' }).diff(DateTime.utc(), ['hours', 'minutes']);
  if (diff.as('minutes') <= 0) return 'Expired';
  const hrs = Math.floor(diff.hours);
  const mins = Math.floor(diff.minutes);
  return `${hrs}h ${mins}m remaining`;
}

export function maskCnic(cnic) {
  if (!cnic || cnic.length < 6) return '*****';
  return `${cnic.slice(0, 5)}-*******-${cnic.slice(-1)}`;
}
