import { AppError } from '@/api/client';
import { HttpApi, type SavedSession } from '@/api/http';

type Reply = { status: number; body?: unknown } | 'lost';
let calls: { path: string; method: string; headers: Record<string, string>; body: unknown }[];
let answer: (path: string, headers: Record<string, string>) => Reply;
let saved: SavedSession | null;
let out: jest.Mock;
let api: HttpApi;

const session = (n: number) => ({ accessToken: `a${n}`, refreshToken: `r${n}`, accessTokenExpiresAt: '', user: {} });

beforeEach(() => {
  calls = [];
  saved = session(0);
  out = jest.fn();
  api = new HttpApi('https://x.test/v1', { get: async () => saved, set: async (v) => { saved = v; } }, out);
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const path = url.replace('https://x.test/v1', '');
    const headers = init.headers as Record<string, string>;
    calls.push({ path, method: init.method!, headers, body: init.body && JSON.parse(init.body as string) });
    const r = answer(path, headers);
    if (r === 'lost') throw new TypeError('Network request failed');
    return { ok: r.status < 400, status: r.status, text: async () => (r.body === undefined ? '' : JSON.stringify(r.body)) };
  }) as unknown as typeof fetch;
});

test('several expired calls share one refresh, because a refresh token works once', async () => {
  let n = 0;
  answer = (path, h) => (path === '/auth/refresh' ? { status: 200, body: session(++n) } : h.Authorization === 'Bearer a1' ? { status: 200, body: {} } : { status: 401, body: {} });
  await Promise.all([api.me(), api.myTrips(), api.bookings()]);
  expect(calls.filter((c) => c.path === '/auth/refresh')).toHaveLength(1);
  expect(saved?.refreshToken).toBe('r1');
  expect(out).not.toHaveBeenCalled();
});

test('a refused refresh signs out, a lost one does not', async () => {
  answer = (path) => (path === '/auth/refresh' ? 'lost' : { status: 401 });
  await expect(api.me()).rejects.toMatchObject({ code: 'NETWORK' });
  expect(saved?.refreshToken).toBe('r0');
  answer = () => ({ status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'Sign in again.' } } });
  await expect(api.me()).rejects.toMatchObject({ code: 'UNAUTHENTICATED', message: 'Sign in again.' });
  expect(saved).toBeNull();
  expect(out).toHaveBeenCalledTimes(1);
});

test('a sign-in that is still good is used as it is, so opening the app or connecting never spends the refresh token', async () => {
  answer = () => ({ status: 200, body: session(6) });
  saved = { ...session(5), accessTokenExpiresAt: new Date(Date.now() + 3600000).toISOString() };
  expect(await api.restore()).toBe(true);
  expect(await api.freshToken()).toBe('a5');
  expect(calls).toHaveLength(0);
  saved = { ...session(5), accessTokenExpiresAt: new Date(Date.now() + 30000).toISOString() };
  expect(await api.freshToken()).toBe('a6');
  expect(calls.map((c) => c.path)).toEqual(['/auth/refresh']);
});

test('sending again after a lost answer repeats the key; after an answer it is a new request', async () => {
  answer = () => 'lost';
  await expect(api.book({ tripId: 't', seats: 1 })).rejects.toBeInstanceOf(AppError);
  answer = () => ({ status: 201, body: { id: 'b' } });
  await api.book({ tripId: 't', seats: 1 });
  await api.book({ tripId: 't', seats: 1 });
  const keys = calls.map((c) => c.headers['Idempotency-Key']);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});

test('errors carry the server message, and a proxy page does not break the app', async () => {
  answer = () => ({ status: 400, body: { error: { code: 'VALIDATION_FAILED', message: 'Check the form.', fields: { phone: 'Not a phone number.' } } } });
  await expect(api.resendOtp('x')).rejects.toMatchObject({ code: 'VALIDATION_FAILED', fields: { phone: 'Not a phone number.' } });
  (globalThis.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 502, text: async () => '<html>' });
  await expect(api.config()).rejects.toMatchObject({ code: 'INTERNAL' });
});

test('queries leave out empty filters', async () => {
  answer = () => ({ status: 200, body: { items: [] } });
  await api.searchTrips({ from: 'abuja', to: 'makurdi', date: '2026-12-28', seats: 2, departAfter: undefined });
  expect(calls[0].path).toBe('/trips/search?pageSize=50&from=abuja&to=makurdi&date=2026-12-28&seats=2');
});
