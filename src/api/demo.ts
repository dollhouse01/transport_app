import { addDays, hoursLabel, watDate, watInstant } from '@/lib/format';
import { isLocal, routeError, rulesFor } from '@/lib/places';
import { walletPart } from '@/lib/wallet';
import { normalisePhone } from '@/lib/validate';
import { AppError, type InterRideApi } from './client';
import type * as C from './contract';

/**
 * A stand-in backend that lives on the phone, for trying the app without a server.
 * It follows the contract's rules and plays the other side: made-up drivers answer offers,
 * and a made-up passenger makes one on each trip the person posts.
 */

export const DEMO_OTP = '123456';
const ME = 'me';
const REPLY_AFTER_MS = 3000;
const HOUR = 3600000;

const city = (name: string, state: string, lat: number, lng: number, metro: string | null = null): C.City => ({ id: name.toLowerCase().replace(/\s+/g, '-'), name, state, metro, lat, lng });
/** The one promotion code the demo knows. */
export const DEMO_PROMO = 'WELCOME';
const PROMO_KOBO = 200000;
const WALLET_LIMIT_KOBO = 5000000;
export const DEMO_CONFIG: C.PublicConfig = {
  currency: 'NGN',
  fee: { type: 'fixed', amountKobo: 50000 },
  maxCounterOffers: 3,
  minOfferPercent: 50,
  offerExpiryMinutes: 120,
  paymentWindowMinutes: 15,
  noShowGraceMinutes: 30,
  customerKycRequired: false,
  livenessRequired: true,
  webLiveness: 'passengers',
  walletTopUpsEnabled: true,
  cancellation: { fullRefundHoursBefore: 24, lateRefundPercent: 50, feeRefundable: false },
  local: {
    fee: { type: 'fixed', amountKobo: 10000 }, minOfferPercent: 50, offerExpiryMinutes: 30, paymentWindowMinutes: 10, noShowGraceMinutes: 10,
    cancellation: { fullRefundHoursBefore: 1, lateRefundPercent: 50, feeRefundable: false },
  },
  termsVersion: 'demo',
  cities: [
    city('Gwagwalada', 'FCT', 8.94, 7.08, 'abuja'), city('Gwarinpa', 'FCT', 9.11, 7.4, 'abuja'), city('Karu', 'FCT', 9.02, 7.56, 'abuja'), city('Kubwa', 'FCT', 9.15, 7.32, 'abuja'),
    city('Lugbe', 'FCT', 8.98, 7.37, 'abuja'), city('Mararaba', 'Nasarawa', 9.03, 7.6, 'abuja'), city('Nyanya', 'FCT', 9.03, 7.58, 'abuja'), city('Suleja', 'Niger', 9.18, 7.18, 'abuja'), city('Wuse', 'FCT', 9.07, 7.47, 'abuja'),
    city('Gboko', 'Benue', 7.32, 9.0), city('Otukpo', 'Benue', 7.19, 8.13),
    city('Abuja', 'FCT', 9.06, 7.49), city('Benin City', 'Edo', 6.34, 5.62), city('Enugu', 'Enugu', 6.45, 7.5), city('Ibadan', 'Oyo', 7.38, 3.93), city('Jos', 'Plateau', 9.92, 8.89), city('Kaduna', 'Kaduna', 10.52, 7.44),
    city('Kano', 'Kano', 12.0, 8.52), city('Lagos', 'Lagos', 6.52, 3.38), city('Lokoja', 'Kogi', 7.8, 6.74), city('Makurdi', 'Benue', 7.73, 8.54), city('Owerri', 'Imo', 5.48, 7.03), city('Port Harcourt', 'Rivers', 4.82, 7.03),
  ],
};
const cityById = (id: string) => DEMO_CONFIG.cities.find((c) => c.id === id) ?? fail('VALIDATION_FAILED', 'Choose a city from the list.');

type StoredTrip = C.Trip & { plateNumber: string };
type StoredNegotiation = Pick<C.Negotiation, 'id' | 'status' | 'passenger' | 'seats' | 'turn' | 'offers' | 'bookingId' | 'createdAt'> & { tripId: string; expiresAt: string };
type StoredBooking = Omit<C.Booking, 'trip' | 'can' | 'myRole' | 'plateNumber' | 'boardingCode'> & { tripId: string; code: string; reviewed: boolean; fromCreditKobo: number };

interface State {
  seq: number;
  account: (C.Me & { password: string }) | null;
  signedIn: boolean;
  verification: C.DriverVerification;
  kyc: C.CustomerKyc;
  liveness: C.LivenessCheck[];
  wallet: { balanceKobo: number; creditKobo: number; entries: C.WalletEntry[]; codes: string[] };
  topUps: C.TopUp[];
  vehicles: C.Vehicle[];
  bank: C.BankAccount | null;
  trips: StoredTrip[];
  negotiations: StoredNegotiation[];
  bookings: StoredBooking[];
  payments: C.Payment[];
  messages: C.Message[];
  notices: C.Notification[];
  tickets: C.Ticket[];
  locations: Record<string, C.TripLocation>;
}

const EMPTY: State = {
  seq: 0, account: null, signedIn: false, bank: null,
  verification: {
    status: 'not_submitted', reason: null, dateOfBirth: null, identityType: null, identityNumberMasked: null, licenceNumber: null, licenceExpiresOn: null,
    identityFileId: null, licenceFileId: null, selfieFileId: null, submittedAt: null, reviewedAt: null, identityCheckConsentAt: null,
  },
  kyc: { status: 'not_submitted', reason: null, dateOfBirth: null, identityType: null, identityNumberMasked: null, address: null, submittedAt: null, reviewedAt: null },
  liveness: [], wallet: { balanceKobo: 0, creditKobo: 0, entries: [], codes: [] }, topUps: [],
  vehicles: [], trips: [], negotiations: [], bookings: [], payments: [], messages: [], notices: [], tickets: [], locations: {},
};

export interface DemoOptions {
  now?: () => number;
  load?: () => Promise<string | null>;
  save?: (json: string) => Promise<void>;
  latencyMs?: number;
}

const DRIVERS: [string, number, number, C.PublicVehicle, string][] = [
  ['Musa A.', 4.9, 212, { make: 'Toyota', model: 'Camry', year: 2012, colour: 'Silver', verified: true }, 'ABC 482 KD'],
  ['Grace O.', 4.8, 96, { make: 'Honda', model: 'Accord', year: 2014, colour: 'Black', verified: true }, 'MKD 117 BN'],
  ['Ibrahim S.', 4.7, 140, { make: 'Toyota', model: 'Sienna', year: 2011, colour: 'Blue', verified: true }, 'KJA 905 LG'],
];
/** From, to, pickup, drop-off, fare in naira. */
type Route = [string, string, string, string, number];
/** Time, seats, difference in fare. */
type Slot = [string, number, number];
const LONG: Route[] = [
  ['abuja', 'makurdi', 'Jabi Motor Park', 'Wurukum Roundabout', 12000], ['makurdi', 'abuja', 'Wurukum Roundabout', 'Jabi Motor Park', 12000],
  ['abuja', 'gboko', 'Jabi Motor Park', 'Gboko Main Market', 14000], ['gboko', 'abuja', 'Gboko Main Market', 'Jabi Motor Park', 14000],
  ['nyanya', 'otukpo', 'Nyanya Bridge', 'Otukpo Main Market', 13000], ['otukpo', 'abuja', 'Otukpo Main Market', 'Jabi Motor Park', 13000],
];
const SHORT: Route[] = [
  ['kubwa', 'wuse', 'Kubwa NNPC Junction', 'Wuse Market', 1500], ['wuse', 'kubwa', 'Wuse Market', 'Kubwa NNPC Junction', 1500],
  ['gwarinpa', 'wuse', 'Gwarinpa First Avenue', 'Wuse Market', 1200], ['mararaba', 'wuse', 'Mararaba Market', 'Wuse Market', 1300],
  ['nyanya', 'wuse', 'Nyanya Bridge', 'Wuse Market', 1000], ['lugbe', 'wuse', 'Lugbe Federal Housing', 'Wuse Market', 1000],
  ['gwagwalada', 'wuse', 'Gwagwalada Market', 'Wuse Market', 2000], ['suleja', 'kubwa', 'Suleja Motor Park', 'Kubwa NNPC Junction', 1000],
];
const LONG_SLOTS: Slot[] = [['07:00', 3, 0], ['09:30', 2, 1000], ['14:00', 5, -1500]];
const SHORT_SLOTS: Slot[] = [['06:30', 3, 0], ['12:30', 2, 200], ['17:30', 4, -100]];

const AMAKA: C.PublicUser = { id: 'demo_amaka', displayName: 'Amaka O.', photoFileId: null, rating: 4.9, reviewCount: 11 };

function fail(code: C.ErrorCode, message: string): never { throw new AppError(code, message); }
const page = <T>(items: T[]): C.Page<T> => ({ items, total: items.length, page: 1, pageSize: 50 });
const masked = (n: string) => n.slice(-4).padStart(n.length, '•');
const wholeNaira = (kobo: number) => Math.round(kobo / 10000) * 10000;

export class DemoBackend implements InterRideApi {
  private s: State | null = null;
  private now: () => number;

  constructor(private opts: DemoOptions = {}) {
    this.now = opts.now ?? Date.now;
  }

  // ---- plumbing ----

  private iso = (offsetMs = 0) => new Date(this.now() + offsetMs).toISOString();
  private id(prefix: string) { return `${prefix}_${++this.st.seq}`; }
  private get st() { return this.s!; }

  private async run<T>(work: () => T): Promise<T> {
    if (this.opts.latencyMs) await new Promise((r) => setTimeout(r, this.opts.latencyMs));
    if (!this.s) {
      const saved = await this.opts.load?.();
      // Over an empty state, because an older version of the app may have saved fewer kinds of record.
      this.s ??= { ...JSON.parse(JSON.stringify(EMPTY)), ...JSON.parse(saved ?? '{}') } as State;
    }
    this.seedTrips();
    this.tick();
    try {
      // Copies, so a screen can never change the stored records.
      const out = work();
      return out === undefined ? out : (JSON.parse(JSON.stringify(out)) as T);
    } finally {
      await this.opts.save?.(JSON.stringify(this.s));
    }
  }
  private authed<T>(work: () => T) {
    return this.run(() => (this.st.signedIn ? work() : fail('UNAUTHENTICATED', 'Sign in to continue.')));
  }

  private seedTrips() {
    const today = watDate(new Date(this.now()));
    const used = new Set([...this.st.negotiations, ...this.st.bookings].map((x) => x.tripId));
    this.st.trips = this.st.trips.filter((t) => t.driver.id === ME || used.has(t.id) || watDate(t.departureAt) >= today);
    for (let day = 0; day < 14; day++) {
      const date = addDays(today, day);
      if (this.st.trips.some((t) => t.id.startsWith(`demo_${date}`) && !used.has(t.id))) continue;
      const add = (routes: Route[], slots: Slot[], scope: C.TripScope, hours: number) => routes.forEach(([from, to, pickup, dropoff, fare], r) => slots.forEach(([time, seats, extra], i) => {
        const id = `demo_${date}_${scope}_${r}_${i}`;
        if (used.has(id)) return;
        const [displayName, rating, completedTrips, vehicle, plateNumber] = DRIVERS[i];
        const departureAt = watInstant(date, time);
        const farePerSeatKobo = (fare + extra) * 100;
        this.st.trips.push({
          id, status: 'published', scope, origin: cityById(from), destination: cityById(to), pickup: { name: pickup }, dropoff: { name: dropoff }, stops: [],
          departureAt, estimatedArrivalAt: new Date(Date.parse(departureAt) + hours * HOUR).toISOString(), seatsTotal: seats, seatsAvailable: seats,
          farePerSeatKobo, minOfferKobo: this.minOffer(farePerSeatKobo, scope), luggageAllowance: 'One bag per person', notes: null,
          driver: { id: `demo_driver_${i}`, displayName, photoFileId: null, rating, reviewCount: Math.round(completedTrips / 2), completedTrips, idVerified: true, licenceVerified: true },
          vehicle, plateNumber, startedAt: null, completedAt: null, cancelledAt: null, cancelReason: null, createdAt: this.iso(),
        });
      }));
      add(LONG, LONG_SLOTS, 'intercity', 4.5);
      if (day < 7) add(SHORT, SHORT_SLOTS, 'local', 0.75);
    }
  }
  private minOffer = (fare: number, scope: C.TripScope) => Math.ceil((fare * rulesFor(DEMO_CONFIG, { scope }).minOfferPercent) / 10000) * 100;

  /** Time-based changes: expiries and the made-up people's replies. */
  private tick() {
    const now = this.now();
    for (const n of this.st.negotiations) {
      if (n.turn && Date.parse(n.expiresAt) <= now) this.close(n, 'expired');
    }
    for (const b of this.st.bookings) {
      if (b.status === 'awaiting_payment' && b.payBefore && Date.parse(b.payBefore) <= now) {
        b.status = 'expired';
        b.payBefore = null;
        this.releaseSeats(b);
        this.releaseWallet(b);
        this.notify('booking_expired', 'Seat hold ended', 'Payment was not completed in time, so the seat was released.', { bookingId: b.id });
      }
      if (b.passenger.id !== ME && b.status === 'awaiting_payment' && now - Date.parse(b.createdAt) >= REPLY_AFTER_MS) this.confirmPaid(b);
    }
    for (const t of this.st.trips) {
      if (t.driver.id === ME && t.status === 'published' && Date.parse(t.departureAt) > now && !this.st.negotiations.some((n) => n.tripId === t.id)) {
        this.openNegotiation(t, AMAKA, 1, Math.max(t.minOfferKobo, wholeNaira(t.farePerSeatKobo * 0.82)));
      }
    }
    for (const n of [...this.st.negotiations]) this.autoReply(n, now);
  }

  private autoReply(n: StoredNegotiation, now: number) {
    const theirs: C.Party = this.sideOf(n) === 'driver' ? 'passenger' : 'driver';
    const last = n.offers[n.offers.length - 1];
    if (n.turn !== theirs || now - Date.parse(last.createdAt) < REPLY_AFTER_MS) return;
    const trip = this.findTrip(n.tripId);
    if (trip.status !== 'published' || trip.seatsAvailable < n.seats) return this.close(n, 'declined');
    const share = last.amountPerSeatKobo / trip.farePerSeatKobo;
    const range = this.counterRange(n);
    if (theirs === 'driver' ? share >= 0.9 : share <= 0.92) this.agree(n);
    else if (range) this.addCounter(n, theirs, Math.min(range.maxKobo, Math.max(range.minKobo, wholeNaira((range.minKobo + range.maxKobo) / 2))));
    else if (theirs === 'passenger' || share >= 0.8) this.agree(n);
    else this.close(n, 'exhausted');
  }

  private notify(type: C.NotificationType, title: string, body: string, data: C.Notification['data'] = {}) {
    this.st.notices.unshift({ id: this.id('note'), type, title, body, data, readAt: null, createdAt: this.iso() });
  }

  private findTrip(id: string) { return this.st.trips.find((t) => t.id === id) ?? fail('NOT_FOUND', 'This trip is no longer available.'); }
  private findBooking(id: string) { return this.st.bookings.find((b) => b.id === id) ?? fail('NOT_FOUND', 'Booking not found.'); }
  private findNegotiation(id: string) { return this.st.negotiations.find((n) => n.id === id) ?? fail('NOT_FOUND', 'Offer not found.'); }
  private ownTrip(id: string) {
    const t = this.findTrip(id);
    return t.driver.id === ME ? t : fail('FORBIDDEN', 'Only the driver can do this.');
  }
  private sideOf = (n: StoredNegotiation): C.Party => (n.passenger.id === ME ? 'passenger' : 'driver');

  private tripView = ({ plateNumber: _, ...t }: StoredTrip): C.Trip => t;

  /** Whoever's turn it is: the amounts they may counter with, or null. */
  private counterRange(n: StoredNegotiation) {
    if (!n.turn || n.offers.length > DEMO_CONFIG.maxCounterOffers) return null;
    const latest = (by: C.Party) => [...n.offers].reverse().find((o) => o.by === by)?.amountPerSeatKobo;
    const driver = latest('driver');
    const minKobo = latest('passenger')! + 100;
    const maxKobo = driver === undefined ? this.findTrip(n.tripId).farePerSeatKobo : driver - 100;
    return minKobo <= maxKobo ? { minKobo, maxKobo } : null;
  }
  private negotiationView(n: StoredNegotiation): C.Negotiation {
    const { tripId, ...rest } = n;
    const myRole = this.sideOf(n);
    const mine = n.turn === myRole;
    const countersUsed = n.offers.length - 1;
    return {
      ...rest, myRole, trip: this.tripView(this.findTrip(tripId)), expiresAt: n.turn ? n.expiresAt : null,
      currentAmountPerSeatKobo: n.offers[n.offers.length - 1].amountPerSeatKobo, countersUsed,
      countersLeft: Math.max(0, DEMO_CONFIG.maxCounterOffers - countersUsed),
      can: { accept: mine, decline: mine, counter: mine ? this.counterRange(n) : null },
    };
  }
  private bookingView(b: StoredBooking): C.Booking {
    const { tripId, code, reviewed, fromCreditKobo: _, ...rest } = b;
    const trip = this.findTrip(tripId);
    const mine = b.passenger.id === ME;
    const driving = trip.driver.id === ME;
    const paid = b.confirmedAt !== null;
    return {
      ...rest, myRole: mine ? 'passenger' : 'driver', trip: this.tripView(trip),
      boardingCode: mine && paid ? code : null, plateNumber: mine && paid ? trip.plateNumber : null,
      can: {
        pay: mine && ['awaiting_payment', 'payment_processing'].includes(b.status),
        cancel: mine && ['awaiting_payment', 'confirmed'].includes(b.status),
        checkIn: driving && b.status === 'confirmed',
        markNoShow: driving && b.status === 'confirmed' && this.now() >= Date.parse(trip.departureAt) + rulesFor(DEMO_CONFIG, trip).noShowGraceMinutes * 60000,
        confirmArrival: mine && b.status === 'in_progress' && b.driverCompletedAt !== null,
        dispute: ['in_progress', 'no_show'].includes(b.status),
        review: b.status === 'completed' && !reviewed,
        message: ['confirmed', 'checked_in', 'in_progress'].includes(b.status),
      },
    };
  }

  private releaseSeats(b: StoredBooking) {
    const t = this.findTrip(b.tripId);
    t.seatsAvailable += b.seats;
    if (t.status === 'full') t.status = 'published';
  }
  private createBooking(t: StoredTrip, passenger: C.PublicUser, seats: number, fare: number, negotiationId: string | null): StoredBooking {
    if (!['published', 'full'].includes(t.status) || Date.parse(t.departureAt) <= this.now()) fail('TRIP_NOT_BOOKABLE', 'This trip is no longer taking bookings.');
    if (t.seatsAvailable < seats) fail('SEATS_UNAVAILABLE', 'Those seats have just been taken.');
    t.seatsAvailable -= seats;
    if (t.seatsAvailable === 0) t.status = 'full';
    const { fee, paymentWindowMinutes } = rulesFor(DEMO_CONFIG, t);
    const feeKobo = fee.type === 'fixed' ? fee.amountKobo : Math.round((fare * seats * fee.percent) / 100);
    const id = this.id('bk');
    const b: StoredBooking = {
      id, reference: `R2G-DEMO${String(this.st.seq).padStart(4, '0')}`, status: 'awaiting_payment', tripId: t.id, passenger, negotiationId, seats,
      farePerSeatKobo: fare, fareTotalKobo: fare * seats, feeKobo, totalKobo: fare * seats + feeKobo, refundedKobo: 0, fromWalletKobo: 0, fromCreditKobo: 0,
      payBefore: this.iso(paymentWindowMinutes * 60000), code: String(1000 + ((this.st.seq * 2741) % 9000)), confirmedAt: null, checkedInAt: null,
      driverCompletedAt: null, passengerConfirmedAt: null, completedAt: null, cancelledAt: null, cancelReason: null, reviewed: false, createdAt: this.iso(),
    };
    this.st.bookings.push(b);
    return b;
  }
  private confirmPaid(b: StoredBooking) {
    b.status = 'confirmed';
    b.confirmedAt = this.iso();
    b.payBefore = null;
    const t = this.findTrip(b.tripId);
    this.notify('booking_confirmed', 'Booking confirmed', `${t.origin.name} to ${t.destination.name}, booking ${b.reference}.`,
      b.passenger.id === ME ? { bookingId: b.id } : { tripId: t.id });
  }

  private newOffer = (n: { offers: C.Offer[] }, by: C.Party, amountPerSeatKobo: number) => {
    n.offers.push({ id: this.id('off'), round: n.offers.length, by, amountPerSeatKobo, status: 'open', createdAt: this.iso() });
  };
  private openNegotiation(t: StoredTrip, passenger: C.PublicUser, seats: number, fare: number) {
    const n: StoredNegotiation = {
      id: this.id('neg'), tripId: t.id, passenger, seats, status: 'pending_response', turn: 'driver', offers: [],
      expiresAt: this.offerExpiry(t), bookingId: null, createdAt: this.iso(),
    };
    this.newOffer(n, 'passenger', fare);
    this.st.negotiations.push(n);
    if (passenger.id !== ME) this.notify('offer_received', 'New offer', `${passenger.displayName} made an offer on your trip.`, { negotiationId: n.id });
    return n;
  }
  private offerExpiry = (t: C.Trip) => new Date(Math.min(this.now() + rulesFor(DEMO_CONFIG, t).offerExpiryMinutes * 60000, Date.parse(t.departureAt))).toISOString();
  private addCounter(n: StoredNegotiation, by: C.Party, fare: number) {
    n.offers[n.offers.length - 1].status = 'countered';
    this.newOffer(n, by, fare);
    n.status = 'counteroffered';
    n.turn = by === 'driver' ? 'passenger' : 'driver';
    n.expiresAt = this.offerExpiry(this.findTrip(n.tripId));
    if (this.sideOf(n) !== by) this.notify('offer_countered', 'Counteroffer received', 'Open it to accept, counter or decline.', { negotiationId: n.id });
  }
  private agree(n: StoredNegotiation) {
    const last = n.offers[n.offers.length - 1];
    const b = this.createBooking(this.findTrip(n.tripId), n.passenger, n.seats, last.amountPerSeatKobo, n.id);
    last.status = 'accepted';
    n.bookingId = b.id;
    n.status = 'accepted';
    n.turn = null;
    if (n.passenger.id === ME) this.notify('booking_awaiting_payment', 'Fare agreed', 'Pay now to keep your seat.', { bookingId: b.id });
    return b;
  }
  private close(n: StoredNegotiation, status: 'declined' | 'exhausted' | 'expired') {
    n.offers[n.offers.length - 1].status = status === 'expired' ? 'expired' : 'declined';
    n.status = status;
    n.turn = null;
  }
  private myTurn(id: string) {
    const n = this.findNegotiation(id);
    if (!n.turn) fail(n.status === 'expired' ? 'NEGOTIATION_EXPIRED' : 'INVALID_STATE', 'This negotiation has ended.');
    if (n.turn !== this.sideOf(n)) fail('NOT_YOUR_TURN', 'Wait for the other side to answer.');
    return n;
  }

  private user(): C.Me {
    const { password: _, ...me } = this.st.account!;
    return { ...me, driverStatus: this.st.verification.status, kycStatus: this.st.verification.status === 'approved' ? 'approved' : this.st.kyc.status };
  }
  private publicMe(): C.PublicUser {
    const [first, ...others] = this.st.account!.legalName.trim().split(/\s+/);
    const last = others[others.length - 1];
    return { id: ME, displayName: last ? `${first} ${last[0]}.` : first, photoFileId: this.st.account!.photoFileId, rating: null, reviewCount: 0 };
  }
  private session(): C.Session {
    this.st.signedIn = true;
    return { accessToken: 'demo', accessTokenExpiresAt: this.iso(HOUR), refreshToken: 'demo', user: this.user() };
  }
  private otp = (phone: string): C.OtpSentResponse => ({ phone, expiresAt: this.iso(600000), resendAfter: this.iso(30000), devCode: DEMO_OTP });
  private checkOtp(code: string) { if (code !== DEMO_OTP) fail('OTP_INVALID', 'That code is not right. Check it and try again.'); }

  // ---- account ----

  config = () => this.run(() => DEMO_CONFIG);
  /** Whether the person was signed in when the app last closed. */
  restore = () => this.run(() => this.st.signedIn);

  register: InterRideApi['register'] = (input) => this.run(() => {
    const phone = normalisePhone(input.phone) ?? fail('VALIDATION_FAILED', 'Enter a Nigerian mobile number.');
    if (this.st.account?.phoneVerified && this.st.account.phone === phone) fail('PHONE_TAKEN', 'This number already has an account. Sign in instead.');
    this.s = JSON.parse(JSON.stringify(EMPTY)) as State;
    this.st.account = {
      id: ME, legalName: input.legalName, phone, phoneVerified: false, email: input.email ?? null, photoFileId: null, emergencyContact: null,
      status: 'active', driverStatus: 'not_submitted', kycStatus: 'not_submitted', createdAt: this.iso(), password: input.password,
    };
    return this.otp(phone);
  });
  resendOtp: InterRideApi['resendOtp'] = (phone) => this.run(() => this.otp(phone));
  verifyOtp: InterRideApi['verifyOtp'] = ({ code }) => this.run(() => {
    if (!this.st.account) fail('NOT_FOUND', 'Start again from Sign up.');
    this.checkOtp(code);
    this.st.account!.phoneVerified = true;
    return this.session();
  });
  login: InterRideApi['login'] = ({ identifier, password }) => this.run(() => {
    const a = this.st.account;
    const known = a && (a.phone === normalisePhone(identifier) || (a.email && a.email.toLowerCase() === identifier.trim().toLowerCase()));
    if (!known || a.password !== password) fail('INVALID_CREDENTIALS', 'Phone number or password is not right.');
    if (!a!.phoneVerified) fail('PHONE_NOT_VERIFIED', 'Verify your phone number first.');
    return this.session();
  });
  forgotPassword: InterRideApi['forgotPassword'] = (phone) => this.run(() => this.otp(phone));
  resetPassword: InterRideApi['resetPassword'] = ({ phone, code, newPassword }) => this.run(() => {
    this.checkOtp(code);
    if (this.st.account?.phone !== normalisePhone(phone)) fail('OTP_INVALID', 'That code is not right. Check it and try again.');
    this.st.account!.password = newPassword;
    return this.session();
  });
  logout = () => this.run(() => { this.st.signedIn = false; });

  me = () => this.authed(() => this.user());
  updateMe: InterRideApi['updateMe'] = (patch) => this.authed(() => { Object.assign(this.st.account!, patch); return this.user(); });
  upload: InterRideApi['upload'] = (file, purpose) => this.authed(() => ({ id: file.uri, purpose, mimeType: file.mimeType, sizeBytes: 0, createdAt: this.iso() }));
  fileSource = (id: string) => ({ uri: id });
  registerDevice = () => this.authed(() => undefined);
  unregisterDevice = () => this.run(() => undefined);
  notifications = () => this.authed(() => ({ ...page(this.st.notices), unread: this.st.notices.filter((n) => !n.readAt).length }));
  markNotificationsRead = () => this.authed(() => this.st.notices.forEach((n) => { n.readAt ??= this.iso(); }));
  createTicket: InterRideApi['createTicket'] = (i) => this.authed(() => this.ticket(i.category, i.subject, i.description, 'normal', i.bookingId, i.tripId));
  private ticket(category: C.TicketCategory, subject: string, description: string, priority: C.TicketPriority, bookingId?: string, tripId?: string): C.Ticket {
    const t: C.Ticket = {
      id: this.id('tk'), reference: `T-${1000 + this.st.seq}`, category, priority, status: 'open', subject, description, bookingId: bookingId ?? null,
      tripId: tripId ?? null, evidenceFileIds: [], resolution: null, createdAt: this.iso(), updatedAt: this.iso(),
    };
    this.st.tickets.unshift(t);
    return t;
  }
  tickets = () => this.authed(() => page(this.st.tickets));

  // ---- identity check and wallet ----

  private triesLeft = () => 5 - this.st.liveness.filter((c) => c.status === 'failed' && Date.parse(c.expiresAt) > this.now() - 24 * 3600000).length;
  startLiveness = () => this.authed(() => {
    if (this.triesLeft() <= 0) fail('LIVENESS_LIMIT', 'You have used all your tries for now. Try again in 24 hours.');
    const moves: C.LivenessStep[] = ['turn_left', 'turn_right', 'blink', 'smile', 'nod'];
    while (moves.length > 3) moves.splice(Math.floor(Math.random() * moves.length), 1);
    const c: C.LivenessCheck = {
      id: this.id('lv'), status: 'waiting', steps: ['look_straight', ...moves.sort(() => Math.random() - 0.5)], expiresAt: this.iso(5 * 60000),
      failure: null, selfieFileId: null, triesLeft: this.triesLeft(), test: true,
    };
    this.st.liveness.push(c);
    return c;
  });
  private findCheck(id: string) { return this.st.liveness.find((c) => c.id === id) ?? fail('NOT_FOUND', 'Start the face check again.'); }
  /** Answers like the server's test provider: it can't see a face, and fails or gives no answer only for certain phone numbers. */
  sendLiveness: InterRideApi['sendLiveness'] = (id, photos) => this.authed(() => {
    const c = this.findCheck(id);
    if (c.status !== 'waiting') return c;
    if (Date.parse(c.expiresAt) < this.now()) { c.status = 'expired'; return c; }
    if (photos.length !== c.steps.length) fail('VALIDATION_FAILED', 'Send one photo for each step.');
    const phone = this.st.account!.phone;
    c.failure = new Set(photos.map((p) => p.uri)).size < photos.length ? 'steps_not_followed' : phone.endsWith('1111') ? 'not_live' : null;
    c.status = c.failure ? 'failed' : phone.endsWith('9999') ? 'unavailable' : 'passed';
    if (!c.failure) c.selfieFileId = `${c.id}_selfie`;
    c.triesLeft = this.triesLeft();
    return c;
  });
  liveness: InterRideApi['liveness'] = (id) => this.authed(() => this.findCheck(id));

  kyc = () => this.authed(() => this.st.kyc);
  submitKyc: InterRideApi['submitKyc'] = ({ dateOfBirth, identityType, identityNumber, address, identityCheckConsent }) => this.authed(() => {
    if (!identityCheckConsent) fail('CONSENT_REQUIRED', 'Agree to the check to continue.');
    this.st.kyc = { status: 'pending', reason: null, dateOfBirth, identityType, identityNumberMasked: masked(identityNumber), address, submittedAt: this.iso(), reviewedAt: null };
    return this.st.kyc;
  });
  private walletView = (): C.MyWallet => {
    const { balanceKobo, creditKobo, entries } = this.st.wallet;
    return { balanceKobo, creditKobo, status: 'active', limitKobo: WALLET_LIMIT_KOBO, entries: page(entries) };
  };
  private walletEntry(type: C.WalletEntryType, bucket: 'balance' | 'credit', amountKobo: number, more: Partial<C.WalletEntry> = {}) {
    if (!amountKobo) return;
    const w = this.st.wallet;
    const key = bucket === 'balance' ? 'balanceKobo' : 'creditKobo';
    w[key] += amountKobo;
    w.entries.unshift({ id: this.id('we'), type, bucket, amountKobo, balanceAfterKobo: w[key], bookingId: null, note: null, expiresOn: null, createdAt: this.iso(), ...more });
  }
  /** Sets the wallet's part of a booking aside: credit first, then balance. */
  private spendWallet(b: StoredBooking) {
    const { balanceKobo, creditKobo } = this.st.wallet;
    const part = walletPart(b.totalKobo, balanceKobo + creditKobo);
    const credit = Math.min(creditKobo, part);
    const balance = part - credit;
    this.walletEntry('booking_payment', 'credit', -credit, { bookingId: b.id });
    this.walletEntry('booking_payment', 'balance', -balance, { bookingId: b.id });
    b.fromWalletKobo += credit + balance;
    b.fromCreditKobo += credit;
  }
  /** Gives the wallet's part back when the booking ends without being paid. */
  private releaseWallet(b: StoredBooking) {
    if (!b.fromWalletKobo) return;
    this.walletEntry('booking_released', 'balance', b.fromWalletKobo - b.fromCreditKobo, { bookingId: b.id });
    this.walletEntry('booking_released', 'credit', b.fromCreditKobo, { bookingId: b.id });
    b.fromWalletKobo = b.fromCreditKobo = 0;
  }
  wallet = () => this.authed(this.walletView);
  redeem: InterRideApi['redeem'] = (code) => this.authed(() => {
    if (code.trim().toUpperCase() !== DEMO_PROMO) fail('PROMO_INVALID', 'That code is not valid.');
    if (this.st.wallet.codes.includes(DEMO_PROMO)) fail('PROMO_INVALID', 'You have already used this code.');
    this.st.wallet.codes.push(DEMO_PROMO);
    this.walletEntry('promo_credit', 'credit', PROMO_KOBO, { note: 'Welcome to Ride2Geda', expiresOn: addDays(watDate(new Date(this.now())), 90) });
    return this.walletView();
  });
  startTopUp: InterRideApi['startTopUp'] = (amountKobo) => this.authed(() => {
    if (this.st.wallet.balanceKobo + amountKobo > WALLET_LIMIT_KOBO) fail('WALLET_LIMIT', 'That would take your wallet over its limit.');
    const topUp: C.TopUp = { reference: `DEMO-TOPUP-${++this.st.seq}`, amountKobo, status: 'pending', createdAt: this.iso() };
    this.st.topUps.push(topUp);
    return { topUp, checkoutUrl: 'demo:checkout' };
  });
  topUp: InterRideApi['topUp'] = (reference) => this.authed(() => this.st.topUps.find((x) => x.reference === reference) ?? fail('NOT_FOUND', 'Payment not found.'));

  // ---- driver set-up ----

  driverVerification = () => this.authed(() => this.st.verification);
  submitDriverVerification: InterRideApi['submitDriverVerification'] = ({ identityNumber, identityCheckConsent, ...rest }) => this.authed(() => {
    this.st.verification = {
      ...rest, status: 'pending', reason: null, identityNumberMasked: masked(identityNumber), submittedAt: this.iso(), reviewedAt: null,
      identityCheckConsentAt: identityCheckConsent ? this.iso() : null,
    };
    return this.st.verification;
  });
  vehicles = () => this.authed(() => this.st.vehicles);
  addVehicle: InterRideApi['addVehicle'] = (input) => this.authed(() => {
    const v: C.Vehicle = {
      ...input, id: this.id('veh'), status: 'pending', reason: null, documents: input.documents.map((d) => ({ ...d, expiresOn: d.expiresOn ?? null })), createdAt: this.iso(),
    };
    this.st.vehicles.push(v);
    return v;
  });
  updateVehicle: InterRideApi['updateVehicle'] = (id, { documents, ...patch }) => this.authed(() => {
    const v = this.st.vehicles.find((x) => x.id === id) ?? fail('NOT_FOUND', 'Vehicle not found.');
    Object.assign(v, patch, { status: 'pending', reason: null });
    if (documents) v.documents = documents.map((d) => ({ ...d, expiresOn: d.expiresOn ?? null }));
    return v;
  });
  banks = () => this.authed(() => [{ code: '001', name: 'Demo Bank' }, { code: '002', name: 'Example Bank' }]);
  bankAccount = () => this.authed(() => this.st.bank);
  setBankAccount: InterRideApi['setBankAccount'] = ({ bankCode, accountNumber }) => this.authed(() => {
    this.st.bank = {
      bankCode, bankName: bankCode === '001' ? 'Demo Bank' : 'Example Bank', accountNumberMasked: `••••••${accountNumber.slice(-4)}`,
      accountName: this.st.account!.legalName.toUpperCase(),
    };
    return this.st.bank;
  });
  earnings = () => this.authed((): C.DriverEarnings => {
    const mine = this.st.bookings.filter((b) => b.confirmedAt && !b.cancelledAt && this.findTrip(b.tripId).driver.id === ME);
    const status = (b: StoredBooking): C.SettlementStatus => (b.status === 'completed' ? 'ready' : b.status === 'disputed' ? 'on_hold' : 'pending');
    const sum = (s: C.SettlementStatus) => mine.filter((b) => status(b) === s).reduce((n, b) => n + b.fareTotalKobo, 0);
    return {
      pendingKobo: sum('pending'), onHoldKobo: sum('on_hold'), readyKobo: sum('ready'), paidKobo: 0,
      settlements: page(mine.map((b) => ({
        id: `set_${b.id}`, bookingId: b.id, bookingReference: b.reference, amountKobo: b.fareTotalKobo, status: status(b), note: null, createdAt: b.confirmedAt!, paidAt: null,
      })).reverse()),
    };
  });

  // ---- trips ----

  /** A big city stands for all its areas. On a long trip, an area also finds trips that only name its city. */
  private finds(from: string, to: string, t: C.Trip) {
    const local = isLocal(cityById(from), cityById(to));
    const matches = (wanted: string, place: C.City) => place.id === wanted || place.metro === wanted || (!local && place.id === cityById(wanted).metro);
    return (t.scope === 'local') === local && matches(from, t.origin) && matches(to, t.destination);
  }
  searchTrips: InterRideApi['searchTrips'] = (q) => this.run(() => page(this.st.trips
    .filter((t) => t.status === 'published' && this.finds(q.from, q.to, t) && watDate(t.departureAt) === q.date
      && t.seatsAvailable >= (q.seats ?? 1) && Date.parse(t.departureAt) > this.now() && t.farePerSeatKobo <= (q.maxFareKobo ?? Infinity)
      && (!q.departAfter || t.departureAt >= watInstant(q.date, q.departAfter)) && (!q.departBefore || t.departureAt <= watInstant(q.date, q.departBefore))
      && (!q.minRating || (t.driver.rating ?? 0) >= q.minRating))
    .sort((a, b) => (q.sort === 'fare' ? a.farePerSeatKobo - b.farePerSeatKobo
      : q.sort === 'rating' ? (b.driver.rating ?? 0) - (a.driver.rating ?? 0) : a.departureAt.localeCompare(b.departureAt)))
    .map(this.tripView)));
  trip: InterRideApi['trip'] = (id) => this.run(() => this.tripView(this.findTrip(id)));
  reviews: InterRideApi['reviews'] = (userId) => this.run(() => page(userId.startsWith('demo_driver') ? [{
    id: `rev_${userId}`, bookingId: 'demo', reviewer: AMAKA, rating: 5, comment: 'Left on time and drove carefully.', createdAt: this.iso(-9 * 24 * HOUR),
  }] : []));
  myTrips = () => this.authed(() => page(this.st.trips.filter((t) => t.driver.id === ME).sort((a, b) => b.departureAt.localeCompare(a.departureAt)).map(this.tripView)));

  createTrip: InterRideApi['createTrip'] = (i) => this.authed(() => {
    if (this.st.verification.status !== 'approved') fail('DRIVER_NOT_APPROVED', 'Your driver verification must be approved first.');
    const v = this.st.vehicles.find((x) => x.id === i.vehicleId && x.status === 'approved') ?? fail('VEHICLE_NOT_APPROVED', 'Choose an approved vehicle.');
    const origin = cityById(i.originCityId);
    const destination = cityById(i.destinationCityId);
    const wrongRoute = routeError(origin, destination);
    if (wrongRoute) fail('VALIDATION_FAILED', wrongRoute);
    const scope = isLocal(origin, destination) ? 'local' : 'intercity';
    if (Date.parse(i.departureAt) <= this.now()) fail('VALIDATION_FAILED', 'Departure must be in the future.');
    if (i.seats < 1 || i.seats > v.capacity) fail('VALIDATION_FAILED', `This vehicle can take up to ${v.capacity} passengers.`);
    if (this.st.trips.some((t) => t.driver.id === ME && ['published', 'full', 'in_progress'].includes(t.status)
      && t.departureAt < i.estimatedArrivalAt && i.departureAt < t.estimatedArrivalAt)) fail('TRIP_CONFLICT', 'You already have a trip at that time.');
    const t: StoredTrip = {
      id: this.id('trip'), status: 'published', scope, origin, destination, pickup: i.pickup, dropoff: i.dropoff, stops: [], departureAt: i.departureAt,
      estimatedArrivalAt: i.estimatedArrivalAt, seatsTotal: i.seats, seatsAvailable: i.seats, farePerSeatKobo: i.farePerSeatKobo,
      minOfferKobo: this.minOffer(i.farePerSeatKobo, scope), luggageAllowance: i.luggageAllowance ?? null, notes: i.notes ?? null,
      driver: { ...this.publicMe(), completedTrips: 0, idVerified: true, licenceVerified: true },
      vehicle: { make: v.make, model: v.model, year: v.year, colour: v.colour, verified: true }, plateNumber: v.plateNumber,
      startedAt: null, completedAt: null, cancelledAt: null, cancelReason: null, createdAt: this.iso(),
    };
    this.st.trips.push(t);
    return this.tripView(t);
  });
  updateTrip: InterRideApi['updateTrip'] = (id, patch) => this.authed(() => {
    const t = this.ownTrip(id);
    if (!['published', 'full'].includes(t.status)) fail('INVALID_STATE', 'This trip can no longer be changed.');
    const taken = t.seatsTotal - t.seatsAvailable;
    if (taken && (patch.farePerSeatKobo ?? patch.pickup ?? patch.dropoff ?? patch.departureAt)) fail('INVALID_STATE', 'Seats are booked, so only seats, luggage and notes can change.');
    if (patch.seats !== undefined) {
      if (patch.seats < Math.max(1, taken)) fail('VALIDATION_FAILED', `${taken} already booked, so seats can't go below that.`);
      t.seatsTotal = patch.seats;
      t.seatsAvailable = patch.seats - taken;
      t.status = t.seatsAvailable ? 'published' : 'full';
    }
    if (patch.luggageAllowance !== undefined) t.luggageAllowance = patch.luggageAllowance;
    if (patch.notes !== undefined) t.notes = patch.notes;
    if (patch.pickup) t.pickup = patch.pickup;
    if (patch.dropoff) t.dropoff = patch.dropoff;
    if (patch.farePerSeatKobo) { t.farePerSeatKobo = patch.farePerSeatKobo; t.minOfferKobo = this.minOffer(patch.farePerSeatKobo, t.scope); }
    return this.tripView(t);
  });
  cancelTrip: InterRideApi['cancelTrip'] = (id, reason) => this.authed(() => {
    const t = this.ownTrip(id);
    if (!['published', 'full'].includes(t.status)) fail('INVALID_STATE', 'This trip can no longer be cancelled.');
    Object.assign(t, { status: 'cancelled', cancelledAt: this.iso(), cancelReason: reason });
    for (const b of this.st.bookings.filter((x) => x.tripId === id && ['awaiting_payment', 'confirmed', 'checked_in'].includes(x.status))) {
      Object.assign(b, { status: b.confirmedAt ? 'refund_pending' : 'cancelled', cancelledAt: this.iso(), cancelReason: reason, payBefore: null });
    }
    this.st.negotiations.filter((n) => n.tripId === id && n.turn).forEach((n) => this.close(n, 'declined'));
    return this.tripView(t);
  });
  tripBookings: InterRideApi['tripBookings'] = (id) => this.authed(() => {
    this.ownTrip(id);
    return this.st.bookings.filter((b) => b.tripId === id).map((b) => this.bookingView(b));
  });
  startTrip: InterRideApi['startTrip'] = (id, at) => this.authed(() => {
    const t = this.start(this.ownTrip(id));
    if (at) this.st.locations[id] = { tripId: id, ...at };
    return this.tripView(t);
  });
  private start(t: StoredTrip) {
    if (!['published', 'full'].includes(t.status)) fail('INVALID_STATE', 'This trip has already started or ended.');
    const aboard = this.st.bookings.filter((b) => b.tripId === t.id && b.status === 'checked_in');
    if (!aboard.length) fail('INVALID_STATE', 'Check in at least one passenger first.');
    t.status = 'in_progress';
    t.startedAt = this.iso();
    aboard.forEach((b) => { b.status = 'in_progress'; });
    return t;
  }
  completeTrip: InterRideApi['completeTrip'] = (id) => this.authed(() => this.tripView(this.complete(this.ownTrip(id))));
  private complete(t: StoredTrip) {
    if (t.status !== 'in_progress') fail('INVALID_STATE', 'Start the journey before completing it.');
    t.status = 'completed';
    t.completedAt = this.iso();
    delete this.st.locations[t.id];
    for (const b of this.st.bookings.filter((x) => x.tripId === t.id && x.status === 'in_progress')) {
      b.driverCompletedAt = this.iso();
      if (b.passenger.id === ME) this.notify('trip_completed', 'You have arrived', 'Confirm your arrival, or report a problem.', { bookingId: b.id });
      else this.arrived(b);
    }
    return t;
  }
  private arrived(b: StoredBooking) { Object.assign(b, { status: 'completed', passengerConfirmedAt: this.iso(), completedAt: this.iso() }); }
  sendLocation: InterRideApi['sendLocation'] = (tripId, at) => this.authed(() => {
    if (this.ownTrip(tripId).status !== 'in_progress') fail('INVALID_STATE', 'Location is only shared during the journey.');
    this.st.locations[tripId] = { tripId, ...at };
  });
  tripLocation: InterRideApi['tripLocation'] = (tripId) => this.authed(() => this.st.locations[tripId] ?? null);
  sos: InterRideApi['sos'] = (tripId, { message }) => this.authed(() => this.ticket('sos', 'SOS', message ?? '', 'urgent', undefined, tripId));

  // ---- negotiation ----

  negotiations: InterRideApi['negotiations'] = (role) => this.authed(() => page(this.st.negotiations.filter((n) => this.sideOf(n) === role).map((n) => this.negotiationView(n)).reverse()));
  negotiation: InterRideApi['negotiation'] = (id) => this.authed(() => this.negotiationView(this.findNegotiation(id)));
  startNegotiation: InterRideApi['startNegotiation'] = ({ tripId, seats, amountPerSeatKobo: fare }) => this.authed(() => {
    const t = this.findTrip(tripId);
    if (t.driver.id === ME) fail('OWN_TRIP', "You can't book your own trip.");
    if (t.status !== 'published' || t.seatsAvailable < seats) fail('SEATS_UNAVAILABLE', 'Those seats have just been taken.');
    if (fare < t.minOfferKobo || fare > t.farePerSeatKobo) fail('OFFER_OUT_OF_RANGE', 'That offer is outside the allowed range.');
    if (this.st.negotiations.some((n) => n.tripId === tripId && n.passenger.id === ME && n.turn)) fail('INVALID_STATE', 'You already have an open offer on this trip.');
    return this.negotiationView(this.openNegotiation(t, this.publicMe(), seats, fare));
  });
  counter: InterRideApi['counter'] = (id, { amountPerSeatKobo: fare }) => this.authed(() => {
    const n = this.myTurn(id);
    const range = this.counterRange(n) ?? fail('COUNTER_LIMIT_REACHED', 'No counteroffers are left. Accept or decline.');
    if (fare < range.minKobo || fare > range.maxKobo) fail('OFFER_OUT_OF_RANGE', 'That amount is outside the allowed range.');
    this.addCounter(n, this.sideOf(n), fare);
    return this.negotiationView(n);
  });
  accept: InterRideApi['accept'] = (id) => this.authed(() => {
    const n = this.myTurn(id);
    const b = this.agree(n);
    return { negotiation: this.negotiationView(n), booking: this.bookingView(b) };
  });
  decline: InterRideApi['decline'] = (id) => this.authed(() => {
    const n = this.myTurn(id);
    this.close(n, n.offers.length > DEMO_CONFIG.maxCounterOffers ? 'exhausted' : 'declined');
    return this.negotiationView(n);
  });

  // ---- bookings and payment ----

  bookings = () => this.authed(() => page(this.st.bookings.filter((b) => b.passenger.id === ME).map((b) => this.bookingView(b)).reverse()));
  book: InterRideApi['book'] = ({ tripId, seats }) => this.authed(() => {
    const t = this.findTrip(tripId);
    if (t.driver.id === ME) fail('OWN_TRIP', "You can't book your own trip.");
    return this.bookingView(this.createBooking(t, this.publicMe(), seats, t.farePerSeatKobo, null));
  });
  booking: InterRideApi['booking'] = (id) => this.authed(() => this.bookingView(this.findBooking(id)));
  cancellation: InterRideApi['cancellation'] = (id) => this.authed(() => this.refundFor(this.findBooking(id)));
  private refundFor(b: StoredBooking): C.CancellationPreview {
    if (!b.confirmedAt) return { refundKobo: 0, keptKobo: 0, explanation: 'You have not paid, so there is nothing to refund.' };
    const trip = this.findTrip(b.tripId);
    const { fullRefundHoursBefore: hours, lateRefundPercent } = rulesFor(DEMO_CONFIG, trip).cancellation;
    const early = Date.parse(trip.departureAt) - this.now() >= hours * HOUR;
    const refundKobo = early ? b.fareTotalKobo : Math.round((b.fareTotalKobo * lateRefundPercent) / 100);
    return {
      refundKobo, keptKobo: b.totalKobo - refundKobo,
      explanation: early ? `More than ${hoursLabel(hours)} before departure: the whole fare is refunded, without the booking fee.`
        : `Less than ${hoursLabel(hours)} before departure: ${lateRefundPercent}% of the fare is refunded, without the booking fee.`,
    };
  }
  cancelBooking: InterRideApi['cancelBooking'] = (id, { reason, refundTo }) => this.authed(() => {
    const b = this.findBooking(id);
    if (!this.bookingView(b).can.cancel) fail('INVALID_STATE', 'This booking can no longer be cancelled.');
    this.releaseSeats(b);
    const { refundKobo } = this.refundFor(b);
    Object.assign(b, { status: b.confirmedAt ? 'refund_pending' : 'cancelled', payBefore: null, cancelledAt: this.iso(), cancelReason: reason });
    if (!b.confirmedAt) this.releaseWallet(b);
    else {
      // The card's part goes back first, the wallet's part last, and gift credit after the person's own money.
      const card = Math.min(refundKobo, b.totalKobo - b.fromWalletKobo);
      const own = Math.min(refundKobo - card, b.fromWalletKobo - b.fromCreditKobo);
      this.walletEntry('refund', 'balance', own + (refundTo === 'wallet' ? card : 0), { bookingId: id });
      this.walletEntry('refund', 'credit', refundKobo - card - own, { bookingId: id });
      if (refundTo === 'wallet' || card === 0) Object.assign(b, { status: 'refunded', refundedKobo: refundKobo });
    }
    return this.bookingView(b);
  });
  checkIn: InterRideApi['checkIn'] = (id, code) => this.authed(() => {
    const b = this.findBooking(id);
    if (!this.bookingView(b).can.checkIn) fail('INVALID_STATE', 'Only a paid booking can be checked in.');
    if (b.code !== code) fail('BOARDING_CODE_INVALID', 'That boarding code does not match.');
    Object.assign(b, { status: 'checked_in', checkedInAt: this.iso() });
    return this.bookingView(b);
  });
  markNoShow: InterRideApi['markNoShow'] = (id) => this.authed(() => {
    const b = this.findBooking(id);
    if (!this.bookingView(b).can.markNoShow) fail('INVALID_STATE', 'You can report a no-show after the grace period.');
    b.status = 'no_show';
    return this.bookingView(b);
  });
  confirmArrival: InterRideApi['confirmArrival'] = (id) => this.authed(() => {
    const b = this.findBooking(id);
    if (!this.bookingView(b).can.confirmArrival) fail('INVALID_STATE', 'The driver has not completed the journey yet.');
    this.arrived(b);
    return this.bookingView(b);
  });
  dispute: InterRideApi['dispute'] = (id, { description }) => this.authed(() => {
    const b = this.findBooking(id);
    if (!this.bookingView(b).can.dispute) fail('INVALID_STATE', 'This booking can no longer be disputed.');
    b.status = 'disputed';
    this.ticket('dispute', `Dispute on ${b.reference}`, description, 'high', id);
    return this.bookingView(b);
  });
  receipt: InterRideApi['receipt'] = (id) => this.authed(() => {
    const b = this.findBooking(id);
    const p = this.st.payments.find((x) => x.bookingId === id && x.status === 'successful') ?? fail('NOT_FOUND', 'There is no receipt yet.');
    const t = this.findTrip(b.tripId);
    return {
      bookingReference: b.reference, paymentReference: p.reference, passengerName: this.st.account!.legalName, route: `${t.origin.name} to ${t.destination.name}`,
      departureAt: t.departureAt, seats: b.seats, farePerSeatKobo: b.farePerSeatKobo, fareTotalKobo: b.fareTotalKobo, feeKobo: b.feeKobo, totalKobo: b.totalKobo,
      refundedKobo: b.refundedKobo, paidAt: p.paidAt!,
    };
  });
  messages: InterRideApi['messages'] = (id) => this.authed(() => page(this.st.messages.filter((m) => m.bookingId === id).reverse()));
  sendMessage: InterRideApi['sendMessage'] = (id, body) => this.authed(() => {
    const view = this.bookingView(this.findBooking(id));
    if (!view.can.message) fail('INVALID_STATE', 'Messages are open from payment until the journey ends.');
    const m: C.Message = { id: this.id('msg'), bookingId: id, by: view.myRole, body, createdAt: this.iso() };
    this.st.messages.push(m);
    return m;
  });
  review: InterRideApi['review'] = (id, { rating, comment }) => this.authed(() => {
    const b = this.findBooking(id);
    if (!this.bookingView(b).can.review) fail('INVALID_STATE', 'You can review a completed journey once.');
    b.reviewed = true;
    return { id: this.id('rev'), bookingId: id, reviewer: this.publicMe(), rating, comment: comment ?? null, createdAt: this.iso() };
  });

  initializePayment: InterRideApi['initializePayment'] = ({ bookingId, useWallet }) => this.authed(() => {
    const b = this.findBooking(bookingId);
    if (!this.bookingView(b).can.pay) fail('PAYMENT_WINDOW_CLOSED', 'This booking is no longer waiting for payment.');
    // Each attempt decides the wallet's part again.
    this.releaseWallet(b);
    if (useWallet) this.spendWallet(b);
    const cardKobo = b.totalKobo - b.fromWalletKobo;
    const payment: C.Payment = {
      id: this.id('pay'), reference: `DEMO-${this.st.seq}`, bookingId, gateway: cardKobo ? 'sandbox' : 'wallet', amountKobo: cardKobo || b.totalKobo, currency: 'NGN', status: 'pending',
      refundedKobo: 0, failureReason: null, paidAt: null, createdAt: this.iso(),
    };
    this.st.payments.push(payment);
    if (!cardKobo) {
      Object.assign(payment, { status: 'successful', paidAt: this.iso() });
      this.confirmPaid(b);
    }
    return { payment, checkoutUrl: cardKobo ? 'demo:checkout' : '' };
  });
  payment: InterRideApi['payment'] = (reference) => this.authed(() => this.st.payments.find((x) => x.reference === reference) ?? fail('NOT_FOUND', 'Payment not found.'));

  // ---- demo-only controls: what the other side, the gateway or a reviewer would do ----

  demoApproveDriver = () => this.authed(() => {
    if (this.st.verification.status === 'pending') Object.assign(this.st.verification, { status: 'approved', reviewedAt: this.iso() });
    this.st.vehicles.forEach((v) => { v.status = 'approved'; });
  });
  demoApproveKyc = () => this.authed(() => {
    Object.assign(this.st.kyc, { status: 'approved', reviewedAt: this.iso() });
    this.notify('kyc_status_changed', 'Identity confirmed', 'Your identity check is complete.');
  });
  demoSettlePayment = (reference: string, ok: boolean) => this.authed(() => {
    const top = this.st.topUps.find((x) => x.reference === reference);
    if (top?.status === 'pending') {
      top.status = ok ? 'successful' : 'failed';
      if (ok) this.walletEntry('top_up', 'balance', top.amountKobo);
    }
    const p = this.st.payments.find((x) => x.reference === reference);
    if (!p || p.status !== 'pending') return;
    const b = this.findBooking(p.bookingId);
    if (ok && b.status === 'awaiting_payment') {
      Object.assign(p, { status: 'successful', paidAt: this.iso() });
      this.confirmPaid(b);
    } else Object.assign(p, { status: 'failed', failureReason: 'The payment was declined.' });
  });
  /** Moves a booking on a made-up driver's trip to its next step: board, travel, arrive. */
  demoAdvanceJourney = (bookingId: string) => this.authed(() => {
    const b = this.findBooking(bookingId);
    const t = this.findTrip(b.tripId);
    if (b.status === 'confirmed') Object.assign(b, { status: 'checked_in', checkedInAt: this.iso() });
    else if (b.status === 'checked_in') {
      this.start(t);
      this.st.locations[t.id] = { tripId: t.id, lat: 8.4966, lng: 8.5157, recordedAt: this.iso() };
    } else if (b.status === 'in_progress' && !b.driverCompletedAt) this.complete(t);
  });
  /** The code a made-up passenger would read out. */
  demoBoardingCode = (bookingId: string) => this.authed(() => this.findBooking(bookingId).code);
}
