import { walletPart } from '@/lib/wallet';
import { addDays, countdown, dateTimeLabel, naira, parseNaira, watDate, watInstant } from '@/lib/format';
import { linkFor } from '@/lib/links';
import { normalisePhone, parseDate } from '@/lib/validate';

test('money is shown in naira and read back as kobo', () => {
  expect(naira(1200000)).toBe('₦12,000');
  expect(naira(123456789)).toBe('₦1,234,567.89');
  expect(naira(0)).toBe('₦0');
  expect(parseNaira('₦12,000')).toBe(1200000);
  expect(parseNaira('12.5')).toBeNull();
  expect(parseNaira('-5')).toBeNull();
  expect(parseNaira('')).toBeNull();
});

test('times are Nigerian whatever the phone says', () => {
  expect(watInstant('2026-12-28', '07:00')).toBe('2026-12-28T06:00:00.000Z');
  expect(dateTimeLabel('2026-12-28T06:00:00Z')).toBe('Mon 28 Dec, 07:00');
  expect(watDate('2026-12-28T23:30:00Z')).toBe('2026-12-29');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(countdown(14 * 60000 + 5000)).toBe('14:05');
  expect(countdown(-5)).toBe('0:00');
});

test('phone numbers', () => {
  for (const n of ['0803 123 4567', '+2348031234567', '234-803-123-4567', '8031234567']) expect(normalisePhone(n)).toBe('+2348031234567');
  for (const n of ['', '12345', '0603 123 4567', '+44 7700 900123', '080312345678']) expect(normalisePhone(n)).toBeNull();
});

test('dates that do not exist are refused', () => {
  expect(parseDate('5/3/1990')).toBe('1990-03-05');
  expect(parseDate('31/02/2027')).toBeNull();
  expect(parseDate('1990-03-05')).toBeNull();
});

test('notifications open the right screen', () => {
  expect(linkFor({ type: 'offer_countered', data: { negotiationId: 'n' } })?.href).toEqual({ pathname: '/offer/[id]', params: { id: 'n' } });
  expect(linkFor({ type: 'offer_accepted', data: { negotiationId: 'n', bookingId: 'b' } })?.href).toEqual({ pathname: '/booking/[id]', params: { id: 'b' } });
  expect(linkFor({ type: 'trip_updated', data: {} })).toBeNull();
});

test('the wallet never leaves the card an amount too small to charge', () => {
  expect(walletPart(1250000, 300000)).toBe(300000);
  expect(walletPart(1250000, 1250000)).toBe(1250000);
  expect(walletPart(1250000, 9000000)).toBe(1250000);
  expect(walletPart(1250000, 1245000)).toBe(1240000);
  expect(walletPart(1250000, 1240000)).toBe(1240000);
});
