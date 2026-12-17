/** 1 → "1st", 22 → "22nd", 13 → "13th". */
export function ordinal(day: number): string {
  const teen = day % 100 >= 11 && day % 100 <= 13;
  const suffix = teen ? 'th' : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th');
  return `${day}${suffix}`;
}

/** A 12-hour picker's parts: hour 1–12, minute 0–59, and whether it's PM. */
export type ClockParts = { hour: number; minute: number; pm: boolean };

export function splitTime(minutesOfDay: number): ClockParts {
  const h = Math.floor(minutesOfDay / 60);
  return { hour: h % 12 === 0 ? 12 : h % 12, minute: minutesOfDay % 60, pm: h >= 12 };
}

export function joinTime({ hour, minute, pm }: ClockParts): number {
  return ((hour % 12) + (pm ? 12 : 0)) * 60 + minute;
}

/** Minutes since midnight → "9:00 AM". */
export function formatTime(minutesOfDay: number): string {
  const { hour, minute, pm } = splitTime(minutesOfDay);
  return `${hour}:${String(minute).padStart(2, '0')} ${pm ? 'PM' : 'AM'}`;
}
