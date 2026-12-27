import { DEMO_CONFIG, DEMO_OTP, DemoBackend } from '@/api/demo';
import { watInstant } from '@/lib/format';

let now: number;
let api: DemoBackend;
const pass = (ms: number) => { now += ms; };
const code = (c: string) => expect.objectContaining({ code: c });

beforeEach(async () => {
  now = Date.parse('2026-12-27T10:00:00Z');
  api = new DemoBackend({ now: () => now });
  await api.register({ legalName: 'Ngozi Bello', phone: '08031234567', password: 'long enough', acceptedTermsVersion: 'demo' });
  await api.verifyOtp({ phone: '+2348031234567', code: DEMO_OTP });
});

const find = async (seats = 1) => (await api.searchTrips({ from: 'abuja', to: 'makurdi', date: '2026-12-28', seats })).items;

async function becomeDriver() {
  await api.submitDriverVerification({ dateOfBirth: '1990-01-01', identityType: 'nin', identityNumber: '12345678901', identityFileId: 'a', licenceNumber: 'ABC12345', licenceExpiresOn: '2028-01-01', licenceFileId: 'b', selfieFileId: 'c' });
  const v = await api.addVehicle({ make: 'Toyota', model: 'Corolla', year: 2015, colour: 'Grey', plateNumber: 'ABC 123 DE', capacity: 4, documents: [] });
  await api.demoApproveDriver();
  return (seats = 3) => api.createTrip({
    vehicleId: v.id, originCityId: 'abuja', destinationCityId: 'kaduna', pickup: { name: 'Kubwa' }, dropoff: { name: 'Kawo' },
    departureAt: watInstant('2026-12-28', '08:00'), estimatedArrivalAt: watInstant('2026-12-28', '11:00'), seats, farePerSeatKobo: 1000000,
  });
}

test('the opening offer has a floor and a ceiling', async () => {
  const [t] = await find();
  expect(t.minOfferKobo).toBe(600000);
  await expect(api.startNegotiation({ tripId: t.id, seats: 1, amountPerSeatKobo: 599900 })).rejects.toEqual(code('OFFER_OUT_OF_RANGE'));
  await expect(api.startNegotiation({ tripId: t.id, seats: 1, amountPerSeatKobo: 1200100 })).rejects.toEqual(code('OFFER_OUT_OF_RANGE'));
});

test('three counteroffers at most, taking turns, then accept or decline only', async () => {
  const [t] = await find();
  let n = await api.startNegotiation({ tripId: t.id, seats: 1, amountPerSeatKobo: 600000 });
  await expect(api.accept(n.id)).rejects.toEqual(code('NOT_YOUR_TURN'));
  pass(4000);
  n = await api.negotiation(n.id);
  expect(n).toMatchObject({ status: 'counteroffered', turn: 'passenger', countersUsed: 1, countersLeft: 2 });
  expect(n.can.counter!.minKobo).toBe(600100);
  expect(n.can.counter!.maxKobo).toBe(n.currentAmountPerSeatKobo - 100);
  n = await api.counter(n.id, { amountPerSeatKobo: n.can.counter!.minKobo });
  pass(4000);
  n = await api.negotiation(n.id);
  expect(n).toMatchObject({ turn: 'passenger', countersLeft: 0, can: { accept: true, decline: true, counter: null } });
  await expect(api.counter(n.id, { amountPerSeatKobo: 700000 })).rejects.toEqual(code('COUNTER_LIMIT_REACHED'));
  expect((await api.decline(n.id)).status).toBe('exhausted');
  expect((await api.bookings()).items).toHaveLength(0);
});

test('agreeing holds seats, and an unpaid hold gives them back', async () => {
  const [t] = await find(2);
  const b = await api.book({ tripId: t.id, seats: 2 });
  expect(b).toMatchObject({ status: 'awaiting_payment', fareTotalKobo: 2400000, feeKobo: 50000, totalKobo: 2450000, boardingCode: null, plateNumber: null });
  expect((await api.trip(t.id)).seatsAvailable).toBe(t.seatsAvailable - 2);
  pass(DEMO_CONFIG.paymentWindowMinutes * 60000);
  expect((await api.booking(b.id)).status).toBe('expired');
  expect((await api.trip(t.id)).seatsAvailable).toBe(t.seatsAvailable);
  await expect(api.initializePayment({ bookingId: b.id })).rejects.toEqual(code('PAYMENT_WINDOW_CLOSED'));
});

test('seats cannot be oversold', async () => {
  const [t] = await find();
  await api.book({ tripId: t.id, seats: t.seatsAvailable });
  await expect(api.book({ tripId: t.id, seats: 1 })).rejects.toEqual(code('SEATS_UNAVAILABLE'));
  expect(await find()).toHaveLength(2);
});

test('a failed payment keeps the hold, a good one confirms, and the journey runs to a review', async () => {
  const [t] = await find();
  const b = await api.book({ tripId: t.id, seats: 1 });
  const first = await api.initializePayment({ bookingId: b.id });
  await api.demoSettlePayment(first.payment.reference, false);
  expect((await api.payment(first.payment.reference)).status).toBe('failed');
  expect((await api.booking(b.id)).can.pay).toBe(true);
  const second = await api.initializePayment({ bookingId: b.id });
  await api.demoSettlePayment(second.payment.reference, true);
  const paid = await api.booking(b.id);
  expect(paid).toMatchObject({ status: 'confirmed', payBefore: null });
  expect(paid.boardingCode).toMatch(/^\d{4}$/);
  expect(paid.plateNumber).toBeTruthy();
  await expect(api.confirmArrival(b.id)).rejects.toEqual(code('INVALID_STATE'));
  await api.demoAdvanceJourney(b.id);
  await api.demoAdvanceJourney(b.id);
  expect(await api.tripLocation(t.id)).not.toBeNull();
  await api.demoAdvanceJourney(b.id);
  expect(await api.tripLocation(t.id)).toBeNull();
  expect((await api.booking(b.id)).status).toBe('in_progress');
  expect((await api.confirmArrival(b.id)).status).toBe('completed');
  await api.review(b.id, { rating: 5 });
  await expect(api.review(b.id, { rating: 5 })).rejects.toEqual(code('INVALID_STATE'));
});

test('a driver needs approval, then runs a trip with a boarding code', async () => {
  await expect(api.createTrip({ vehicleId: 'x', originCityId: 'abuja', destinationCityId: 'kaduna', pickup: { name: 'a' }, dropoff: { name: 'b' }, departureAt: '', estimatedArrivalAt: '', seats: 1, farePerSeatKobo: 1 })).rejects.toEqual(code('DRIVER_NOT_APPROVED'));
  const post = await becomeDriver();
  await expect(post(5)).rejects.toEqual(code('VALIDATION_FAILED'));
  const t = await post();
  await expect(post()).rejects.toEqual(code('TRIP_CONFLICT'));
  await expect(api.book({ tripId: t.id, seats: 1 })).rejects.toEqual(code('OWN_TRIP'));
  const [n] = (await api.negotiations('driver')).items;
  expect(n).toMatchObject({ turn: 'driver', myRole: 'driver', can: { counter: { maxKobo: 1000000 } } });
  await api.accept(n.id);
  await expect(api.updateTrip(t.id, { farePerSeatKobo: 500000 })).rejects.toEqual(code('INVALID_STATE'));
  pass(4000);
  const [b] = await api.tripBookings(t.id);
  expect(b).toMatchObject({ status: 'confirmed', myRole: 'driver', boardingCode: null });
  await expect(api.startTrip(t.id)).rejects.toEqual(code('INVALID_STATE'));
  await expect(api.checkIn(b.id, '0000')).rejects.toEqual(code('BOARDING_CODE_INVALID'));
  await api.checkIn(b.id, await api.demoBoardingCode(b.id));
  await api.startTrip(t.id);
  await api.completeTrip(t.id);
  await expect(api.sendLocation(t.id, { lat: 9, lng: 7, recordedAt: '' })).rejects.toEqual(code('INVALID_STATE'));
  expect((await api.earnings()).readyKobo).toBe(n.currentAmountPerSeatKobo);
});

test('a driver who cancels sends everyone their money back', async () => {
  const t = await (await becomeDriver())();
  const [n] = (await api.negotiations('driver')).items;
  await api.accept(n.id);
  pass(4000);
  await api.cancelTrip(t.id, 'I am unwell');
  expect((await api.tripBookings(t.id))[0].status).toBe('refund_pending');
});

async function addMoney(kobo: number) {
  const { topUp } = await api.startTopUp(kobo);
  await api.demoSettlePayment(topUp.reference, true);
}

test('a promotion code works once', async () => {
  await expect(api.redeem('NOPE')).rejects.toEqual(code('PROMO_INVALID'));
  expect(await api.redeem('welcome')).toMatchObject({ creditKobo: 200000, balanceKobo: 0 });
  await expect(api.redeem('WELCOME')).rejects.toEqual(code('PROMO_INVALID'));
});

test('the wallet pays first and the card the rest, and an unpaid hold gives the wallet its part back', async () => {
  await api.redeem('WELCOME');
  await addMoney(300000);
  const [t] = await find();
  const b = await api.book({ tripId: t.id, seats: 1 });
  const { payment, checkoutUrl } = await api.initializePayment({ bookingId: b.id, useWallet: true });
  expect(payment.amountKobo).toBe(b.totalKobo - 500000);
  expect(checkoutUrl).toBeTruthy();
  expect(await api.wallet()).toMatchObject({ creditKobo: 0, balanceKobo: 0 });
  pass(DEMO_CONFIG.paymentWindowMinutes * 60000);
  expect((await api.booking(b.id)).status).toBe('expired');
  expect(await api.wallet()).toMatchObject({ creditKobo: 200000, balanceKobo: 300000 });
});

test('a wallet that covers everything confirms at once, without a payment page', async () => {
  await addMoney(2000000);
  const [t] = await find();
  const b = await api.book({ tripId: t.id, seats: 1 });
  const { payment, checkoutUrl } = await api.initializePayment({ bookingId: b.id, useWallet: true });
  expect(checkoutUrl).toBe('');
  expect(payment).toMatchObject({ gateway: 'wallet', status: 'successful' });
  expect((await api.booking(b.id)).status).toBe('confirmed');
  const { refundKobo } = await api.cancellation(b.id);
  expect((await api.cancelBooking(b.id, { reason: 'x' })).status).toBe('refunded');
  expect((await api.wallet()).balanceKobo).toBe(2000000 - b.totalKobo + refundKobo);
});

test('a card payment is refunded to the card unless the passenger chooses the wallet', async () => {
  for (const refundTo of ['original', 'wallet'] as const) {
    const [t] = await find();
    const b = await api.book({ tripId: t.id, seats: 1 });
    await api.demoSettlePayment((await api.initializePayment({ bookingId: b.id })).payment.reference, true);
    const { refundKobo } = await api.cancellation(b.id);
    expect((await api.cancelBooking(b.id, { reason: 'x', refundTo })).status).toBe(refundTo === 'wallet' ? 'refunded' : 'refund_pending');
    expect((await api.wallet()).balanceKobo).toBe(refundTo === 'wallet' ? refundKobo : 0);
  }
});

test('data saved by an older version of the app still opens', async () => {
  const old = new DemoBackend({ now: () => now, load: async () => JSON.stringify({ seq: 1, signedIn: true, trips: [], negotiations: [], bookings: [], notices: [] }) });
  expect(await old.wallet()).toMatchObject({ balanceKobo: 0, creditKobo: 0 });
});

test('each payment attempt decides the wallet part again', async () => {
  await addMoney(300000);
  const [t] = await find();
  const b = await api.book({ tripId: t.id, seats: 1 });
  expect((await api.initializePayment({ bookingId: b.id, useWallet: true })).payment.amountKobo).toBe(b.totalKobo - 300000);
  expect((await api.initializePayment({ bookingId: b.id, useWallet: true })).payment.amountKobo).toBe(b.totalKobo - 300000);
  expect((await api.initializePayment({ bookingId: b.id, useWallet: false })).payment.amountKobo).toBe(b.totalKobo);
  expect((await api.wallet()).balanceKobo).toBe(300000);
});

test('a face check asks for different movements, passes with one photo each, and says it is only a test', async () => {
  const c = await api.startLiveness();
  expect(c.steps[0]).toBe('look_straight');
  expect(new Set(c.steps).size).toBe(4);
  const photos = c.steps.map((s) => ({ uri: s, name: 'x.jpg', mimeType: 'image/jpeg' }));
  const done = await api.sendLiveness(c.id, photos);
  expect(done).toMatchObject({ status: 'passed', test: true });
  expect(done.selfieFileId).toBeTruthy();
  expect(await api.sendLiveness(c.id, photos)).toEqual(done);
});

test('one photo sent for every movement fails, and five failures end the tries for the day', async () => {
  for (let left = 4; left >= 0; left--) {
    const c = await api.startLiveness();
    const r = await api.sendLiveness(c.id, c.steps.map(() => ({ uri: 'same', name: 'x.jpg', mimeType: 'image/jpeg' })));
    expect(r).toMatchObject({ status: 'failed', failure: 'steps_not_followed', selfieFileId: null, triesLeft: left });
  }
  await expect(api.startLiveness()).rejects.toMatchObject({ code: 'LIVENESS_LIMIT' });
});
