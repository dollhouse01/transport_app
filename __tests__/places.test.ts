import { DEMO_CONFIG, DEMO_OTP, DemoBackend } from '@/api/demo';
import { addDays, watDate } from '@/lib/format';
import { launchRoutes, placeOptions, routeError, rulesFor } from '@/lib/places';

const place = (id: string) => DEMO_CONFIG.cities.find((c) => c.id === id)!;
const tomorrow = addDays(watDate(), 1);

test('drivers can post within one big city or across a state line, and nothing else', () => {
  expect(routeError(place('kubwa'), place('wuse'))).toBeNull();
  expect(routeError(place('abuja'), place('nyanya'))).toBeNull();
  expect(routeError(place('suleja'), place('mararaba'))).toBeNull();
  expect(routeError(place('nyanya'), place('otukpo'))).toBeNull();
  expect(routeError(place('makurdi'), place('gboko'))).toMatch('another state');
  expect(routeError(place('wuse'), place('wuse'))).toMatch('different place');
});

test('a short ride has its own fee and refund rules', () => {
  expect(rulesFor(DEMO_CONFIG, { scope: 'local' }).cancellation.fullRefundHoursBefore).toBe(1);
  expect(rulesFor(DEMO_CONFIG, { scope: 'intercity' }).cancellation.fullRefundHoursBefore).toBe(24);
});

test('Abuja and its areas head the list, and every place is in it once', () => {
  const list = placeOptions(DEMO_CONFIG.cities);
  expect(list[0].value).toBe('abuja');
  expect(list.slice(1, 10).every((o) => o.detail === 'Around Abuja')).toBe(true);
  expect(new Set(list.map((o) => o.value)).size).toBe(DEMO_CONFIG.cities.length);
  expect(list).toHaveLength(DEMO_CONFIG.cities.length);
});

test('a launch route is hidden when the server does not know its place', () => {
  expect(launchRoutes(DEMO_CONFIG.cities)).toHaveLength(4);
  expect(launchRoutes(DEMO_CONFIG.cities.filter((c) => c.id !== 'gboko')).map((r) => r.to)).toEqual(['abuja', 'makurdi', 'otukpo']);
});

test('searching for the city finds its areas, and an area finds long trips that only name the city', async () => {
  const api = new DemoBackend();
  const find = async (from: string, to: string) => (await api.searchTrips({ from, to, date: tomorrow })).items;
  const within = await find('abuja', 'abuja');
  expect(within.length).toBeGreaterThan(10);
  expect(within.every((t) => t.scope === 'local')).toBe(true);
  expect((await find('kubwa', 'wuse')).every((t) => t.origin.id === 'kubwa' && t.destination.id === 'wuse')).toBe(true);
  expect((await find('abuja', 'otukpo')).map((t) => t.origin.id)).toContain('nyanya');
  expect((await find('kubwa', 'makurdi')).length).toBe(3);
  expect(await find('kubwa', 'otukpo')).toHaveLength(0);
});

test('a short ride is charged the short-ride fee', async () => {
  const api = new DemoBackend();
  await api.register({ legalName: 'Ngozi Bello', phone: '08031234567', password: 'long enough', acceptedTermsVersion: 'demo' });
  await api.verifyOtp({ phone: '+2348031234567', code: DEMO_OTP });
  const [ride] = (await api.searchTrips({ from: 'kubwa', to: 'wuse', date: tomorrow })).items;
  expect(await api.book({ tripId: ride.id, seats: 2 })).toMatchObject({ fareTotalKobo: 300000, feeKobo: 10000, totalKobo: 310000 });
});
