const INDIA_TIME_ZONE = 'Asia/Kolkata';

function getIndiaDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { year: Number(value.year), month: Number(value.month), day: Number(value.day) };
}

const indiaDate = new Intl.DateTimeFormat('en-IN', {
  timeZone: INDIA_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const indiaTime = new Intl.DateTimeFormat('en-IN', { timeZone: INDIA_TIME_ZONE, hour: 'numeric', minute: '2-digit' });

/** Display strings (India time) for an activity's start and end instants. */
export function formatSchedule(startsAt: string, endsAt: string) {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  return { date: indiaDate.format(start), startTime: indiaTime.format(start), endTime: indiaTime.format(end) };
}

/** Clock time (India time) of an ISO instant, or an empty string when it is missing or invalid. */
export function formatClockTime(iso: string | undefined) {
  if (!iso) return '';
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? '' : indiaTime.format(value);
}

export function indiaDateInput(value: string) {
  const { year, month, day } = getIndiaDateParts(new Date(value));
  return [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
}

const inputClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: INDIA_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function indiaTimeInput(value: string) {
  return inputClock.format(new Date(value));
}

export function parseIndiaDateTime(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const value = new Date(`${date}T${time}:00+05:30`);
  if (Number.isNaN(value.getTime())) return null;
  const indiaParts = getIndiaDateParts(value);
  const formattedDate = `${indiaParts.year}-${String(indiaParts.month).padStart(2, '0')}-${String(indiaParts.day).padStart(2, '0')}`;
  return formattedDate === date ? value : null;
}

export function validateFutureSchedule(
  date: string,
  startTime: string,
  endTime: string,
  now = Date.now(),
): string | null {
  const startsAt = parseIndiaDateTime(date, startTime);
  const endsAt = parseIndiaDateTime(date, endTime);
  if (!startsAt || !endsAt) return 'Choose a valid date and both activity times.';
  if (startsAt.getTime() <= now) return 'Choose a future date and time.';
  if (endsAt.getTime() <= startsAt.getTime()) return 'End time must be after the start time.';
  return null;
}

export function isAtLeast18InIndia(dateOfBirth: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return false;
  const [birthYear, birthMonth, birthDay] = dateOfBirth.split('-').map(Number);
  const birthDate = new Date(Date.UTC(birthYear, birthMonth - 1, birthDay));
  if (
    birthDate.getUTCFullYear() !== birthYear ||
    birthDate.getUTCMonth() !== birthMonth - 1 ||
    birthDate.getUTCDate() !== birthDay
  )
    return false;

  const today = getIndiaDateParts(now);
  const cutoffYear = today.year - 18;
  const cutoffDay = Math.min(today.day, new Date(Date.UTC(cutoffYear, today.month, 0)).getUTCDate());
  return (
    birthYear < cutoffYear ||
    (birthYear === cutoffYear && (birthMonth < today.month || (birthMonth === today.month && birthDay <= cutoffDay)))
  );
}

/** Formats typed digits as YYYY-MM-DD while the user types a date of birth. */
export function formatDateOfBirthInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}
