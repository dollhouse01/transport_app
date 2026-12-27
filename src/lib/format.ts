/** Nigeria uses West Africa Time (UTC+1) all year, whatever the phone is set to. */
const WAT_OFFSET_MS = 60 * 60 * 1000;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

export function naira(kobo: number): string {
  const sign = kobo < 0 ? '-' : '';
  const abs = Math.abs(kobo);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const rest = abs % 100;
  return `${sign}₦${whole}${rest ? `.${pad(rest)}` : ''}`;
}

/** Reads whole naira typed by a person ("12,000", "₦12000"). Returns kobo, or null when it isn't a whole amount. */
export function parseNaira(text: string): number | null {
  const cleaned = text.replace(/[₦,\s]/g, '');
  if (!/^\d{1,9}$/.test(cleaned)) return null;
  return Number(cleaned) * 100;
}

const wat = (iso: string) => new Date(new Date(iso).getTime() + WAT_OFFSET_MS);

export function dayLabel(iso: string): string {
  const d = wat(iso);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
export function timeLabel(iso: string): string {
  const d = wat(iso);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
export const dateTimeLabel = (iso: string) => `${dayLabel(iso)}, ${timeLabel(iso)}`;

/** Calendar day in Nigeria, as YYYY-MM-DD. */
export function watDate(at: Date | string = new Date()): string {
  return wat(typeof at === 'string' ? at : at.toISOString()).toISOString().slice(0, 10);
}
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}
/** A Nigerian day and clock time as an instant. */
export const watInstant = (date: string, time: string) => new Date(`${date}T${time}:00+01:00`).toISOString();

export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${pad(m)}m` : `${m}:${pad(s % 60)}`;
}

export function agoLabel(iso: string, now = Date.now()): string {
  const min = Math.floor((now - Date.parse(iso)) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  return dateTimeLabel(iso);
}

export const seatsLabel = (n: number) => `${n} ${n === 1 ? 'seat' : 'seats'}`;

export const hoursLabel = (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'}`;
