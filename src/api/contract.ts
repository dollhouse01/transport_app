/**
 * Ride2Geda API contract, v1.1. Types only: no runtime code, safe to copy into any client.
 * The API itself compiles against this file, so its replies cannot drift from it unnoticed.
 * Endpoints, rules and error codes: API.md in this folder.
 *
 * Conventions
 * - Money: integer kobo, and the field name ends in `Kobo`. ₦12,000 is 1_200_000.
 * - Times: ISO 8601 in UTC. A `date` or `HH:mm` in a query means Nigerian time (UTC+1).
 * - Ids: UUID strings.
 */

export type Kobo = number;
export type IsoDateTime = string;
/** YYYY-MM-DD */
export type IsoDate = string;
export type Id = string;

export interface Page<T> {
  items: T[];
  total: number;
  /** Starts at 1. */
  page: number;
  /** Default 20, at most 100. */
  pageSize: number;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
}

export interface ApiError {
  error: {
    code: ErrorCode;
    /** Written for people; can be shown as it is. */
    message: string;
    /** For VALIDATION_FAILED: field path to problem. */
    fields?: Record<string, string>;
  };
}

export type ErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'ACCOUNT_SUSPENDED'
  | 'PHONE_NOT_VERIFIED'
  | 'PHONE_TAKEN'
  | 'EMAIL_TAKEN'
  | 'PLATE_TAKEN'
  | 'OTP_INVALID'
  | 'OTP_EXPIRED'
  | 'OTP_TOO_MANY_ATTEMPTS'
  | 'NOT_FOUND'
  | 'DRIVER_NOT_APPROVED'
  | 'VEHICLE_NOT_APPROVED'
  | 'INVALID_STATE'
  | 'TRIP_NOT_BOOKABLE'
  | 'TRIP_CONFLICT'
  | 'OWN_TRIP'
  | 'SEATS_UNAVAILABLE'
  | 'OFFER_OUT_OF_RANGE'
  | 'NOT_YOUR_TURN'
  | 'COUNTER_LIMIT_REACHED'
  | 'NEGOTIATION_EXPIRED'
  | 'NEGOTIATION_LIMIT_REACHED'
  | 'PAYMENT_WINDOW_CLOSED'
  | 'PAYMENT_GATEWAY_ERROR'
  | 'BOARDING_CODE_INVALID'
  | 'KYC_REQUIRED'
  | 'CONSENT_REQUIRED'
  | 'WALLET_FROZEN'
  /** Take the selfie with a liveness check (POST /liveness-checks) and submit again. */
  | 'LIVENESS_REQUIRED'
  /** Too many failed liveness checks today. */
  | 'LIVENESS_LIMIT'
  | 'WALLET_LIMIT'
  | 'WALLET_TOP_UPS_OFF'
  | 'PROMO_INVALID'
  | 'TWO_STEP_REQUIRED'
  | 'TWO_STEP_INVALID'
  | 'OWN_REQUEST'
  | 'RATE_LIMITED'
  | 'INTERNAL';

// ───────────────────────────── Statuses ─────────────────────────────

/** Used for drivers and for vehicles. `needs_update` means an admin asked for more information. */
export type VerificationStatus =
  | 'not_submitted'
  | 'pending'
  | 'needs_update'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'suspended';

export type TripStatus = 'draft' | 'published' | 'full' | 'in_progress' | 'completed' | 'cancelled';

export type NegotiationStatus =
  /** The passenger's opening offer waits for the driver. */
  | 'pending_response'
  /** A counteroffer waits for the other side. */
  | 'counteroffered'
  | 'accepted'
  | 'declined'
  | 'expired'
  /** Declined when no counteroffers were left. */
  | 'exhausted';

export type BookingStatus =
  | 'awaiting_payment'
  | 'payment_processing'
  | 'confirmed'
  | 'checked_in'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  /** Not paid in time; the seats were released. */
  | 'expired'
  | 'refund_pending'
  | 'refunded'
  | 'disputed'
  | 'no_show';

export type PaymentStatus = 'pending' | 'successful' | 'failed' | 'reversed' | 'refund_pending' | 'refunded';

export type RefundStatus =
  | 'pending'
  | 'processing'
  | 'processed'
  | 'failed'
  /** The gateway's answer was lost. Never retried automatically, so nobody is refunded twice. */
  | 'needs_review';

export type SettlementStatus =
  /** Waiting for the journey to be completed. */
  | 'pending'
  | 'on_hold'
  /** Completed; an admin can release it. */
  | 'ready'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'cancelled';

export type TicketCategory = 'complaint' | 'payment' | 'incident' | 'dispute' | 'sos' | 'other';
export type TicketStatus = 'open' | 'in_review' | 'resolved' | 'closed';
export type TicketPriority = 'normal' | 'high' | 'urgent';

// ───────────────────────────── Config and places ─────────────────────────────

/** GET /config. Public. */
/** The rules that differ between long trips and short rides. */
export interface TripRules {
  fee: FeeRule;
  minOfferPercent: number;
  offerExpiryMinutes: number;
  paymentWindowMinutes: number;
  noShowGraceMinutes: number;
  cancellation: {
    /** Cancel at least this long before departure: the whole fare comes back. */
    fullRefundHoursBefore: number;
    /** Percentage of the fare refunded when cancelling later than that. */
    lateRefundPercent: number;
    /** Whether the booking fee also comes back when the passenger cancels. */
    feeRefundable: boolean;
  };
}

/** The TripRules at the top level are for trips whose `scope` is "intercity". */
export interface PublicConfig extends TripRules {
  currency: 'NGN';
  /** The rules for trips whose `scope` is "local". */
  local: TripRules;
  /** Counteroffers allowed after the passenger's opening offer, counting both sides. */
  maxCounterOffers: number;
  termsVersion: string;
  /** When true, a customer needs approved KYC before an offer or a booking. */
  customerKycRequired: boolean;
  /** A selfie for KYC or driver verification must come from a liveness check. */
  livenessRequired: boolean;
  /** Who may do the liveness check on the website. A driver's counts only with "everyone". */
  webLiveness: WebLiveness;
  walletTopUpsEnabled: boolean;
  cities: City[];
}

/** A computer can feed a recording to a browser, so a check on the website is worth less than one in the app. */
export type WebLiveness = 'nobody' | 'passengers' | 'everyone';

/** Charged once per booking, on top of the fare. */
export type FeeRule = { type: 'fixed'; amountKobo: Kobo } | { type: 'percent'; percent: number };

/** A city, or an area of one. */
export interface City {
  /** Slug, for example "abuja". */
  id: string;
  name: string;
  state: string;
  /**
   * For an area in or around a big city, that city's id: "abuja" for Kubwa, and also for Suleja and Mararaba, which are
   * in other states. Null for everything else, Abuja included.
   */
  metro: Id | null;
  /** The middle of the place, near enough for a map. */
  lat: number;
  lng: number;
}

// ───────────────────────────── Accounts ─────────────────────────────

export interface RegisterRequest {
  /** Any Nigerian format; stored as +234… */
  phone: string;
  email?: string;
  /** At least 8 characters. */
  password: string;
  legalName: string;
  /** `termsVersion` from GET /config. */
  acceptedTermsVersion: string;
}

export interface OtpSentResponse {
  phone: string;
  expiresAt: IsoDateTime;
  resendAfter: IsoDateTime;
  /** Only outside production, while no SMS provider is connected. */
  devCode?: string;
}

export interface VerifyOtpRequest {
  phone: string;
  code: string;
}

export interface LoginRequest {
  /** Phone number or email. */
  identifier: string;
  password: string;
}

export interface RefreshRequest {
  refreshToken: string;
}

export interface ResetPasswordRequest {
  phone: string;
  code: string;
  newPassword: string;
}

export interface Session {
  accessToken: string;
  accessTokenExpiresAt: IsoDateTime;
  /** Single use: every refresh returns a new one. */
  refreshToken: string;
  user: Me;
}

export interface Me {
  id: Id;
  legalName: string;
  phone: string;
  phoneVerified: boolean;
  email: string | null;
  photoFileId: Id | null;
  emergencyContact: EmergencyContact | null;
  status: 'active' | 'suspended';
  driverStatus: VerificationStatus;
  kycStatus: VerificationStatus;
  createdAt: IsoDateTime;
}

export interface EmergencyContact {
  name: string;
  phone: string;
  relationship?: string;
}

export interface UpdateMeRequest {
  legalName?: string;
  email?: string | null;
  photoFileId?: Id | null;
  emergencyContact?: EmergencyContact | null;
}

/** What other people may see about a user. */
export interface PublicUser {
  id: Id;
  /** First name and last initial, for example "Musa A." */
  displayName: string;
  photoFileId: Id | null;
  /** 1 to 5 with one decimal, or null before the first review. */
  rating: number | null;
  reviewCount: number;
}

export interface PublicDriver extends PublicUser {
  completedTrips: number;
  idVerified: boolean;
  licenceVerified: boolean;
}

// ───────────────────────────── Files ─────────────────────────────

export type FilePurpose = 'profile_photo' | 'identity' | 'licence' | 'selfie' | 'vehicle' | 'evidence'
  /** A photo from a liveness check. Never uploaded with POST /files. */
  | 'liveness'
  /** Uploaded by an admin with POST /admin/files. */
  | 'company';

/** POST /files, multipart: `file` (JPEG, PNG, WebP or PDF, at most 10 MB) and `purpose`. */
export interface FileRef {
  id: Id;
  purpose: FilePurpose;
  mimeType: string;
  sizeBytes: number;
  createdAt: IsoDateTime;
}

// ───────────────────────────── Liveness check ─────────────────────────────

/** What the person does in front of the camera. Left and right are the person's own. `blink` is a photo with the eyes shut, `nod` with the head lowered. */
export type LivenessStep = 'look_straight' | 'turn_left' | 'turn_right' | 'blink' | 'smile' | 'nod';

/**
 * waiting: send the photos before `expiresAt`. checking: they are being checked. unavailable: there is no
 * clear answer; the person may go on, and an admin looks at the photos.
 */
export type LivenessStatus = 'waiting' | 'checking' | 'passed' | 'failed' | 'unavailable' | 'expired';

/** bad_photo: too dark, blurred or small. different_people: not the same face in every photo. */
export type LivenessFailure = 'not_live' | 'steps_not_followed' | 'no_face' | 'several_faces' | 'bad_photo' | 'different_people';

/** POST /liveness-checks */
export interface StartLivenessRequest {
  /** Must be true: the person agrees to Ride2Geda taking photos of their face, checking that they show a live person, and comparing them with their ID. */
  faceCheckConsent: true;
}

export interface LivenessCheck {
  id: Id;
  status: LivenessStatus;
  /** Chosen at random each time. One photo each, in this order. */
  steps: LivenessStep[];
  expiresAt: IsoDateTime;
  /** Why it failed. Null otherwise. */
  failure: LivenessFailure | null;
  /** When passed or unavailable: use it as `selfieFileId` within 7 days. */
  selfieFileId: Id | null;
  /** Failed tries left in the next 24 hours. */
  triesLeft: number;
  /** The test provider answers, so the result means nothing. Tell the person taking it. */
  test: boolean;
}

// ───────────────────────────── Drivers and vehicles ─────────────────────────────

export type IdentityType = 'nin' | 'passport' | 'voters_card';

export interface SubmitDriverVerificationRequest {
  dateOfBirth: IsoDate;
  identityType: IdentityType;
  identityNumber: string;
  identityFileId: Id;
  licenceNumber: string;
  licenceExpiresOn: IsoDate;
  licenceFileId: Id;
  selfieFileId: Id;
  /** The driver agrees to Ride2Geda checking these details with the issuing authority. */
  identityCheckConsent?: boolean;
}

export interface DriverVerification {
  status: VerificationStatus;
  /** The admin's reason when the status is needs_update, rejected or suspended. */
  reason: string | null;
  dateOfBirth: IsoDate | null;
  identityType: IdentityType | null;
  /** Masked, for example "•••••••1234". */
  identityNumberMasked: string | null;
  licenceNumber: string | null;
  licenceExpiresOn: IsoDate | null;
  identityFileId: Id | null;
  licenceFileId: Id | null;
  selfieFileId: Id | null;
  submittedAt: IsoDateTime | null;
  reviewedAt: IsoDateTime | null;
  identityCheckConsentAt: IsoDateTime | null;
}

/** Customer KYC. Optional unless `customerKycRequired` is on. */
export interface SubmitKycRequest {
  dateOfBirth: IsoDate;
  identityType: IdentityType;
  identityNumber: string;
  identityFileId: Id;
  selfieFileId: Id;
  address: string;
  /** Must be true: the details are checked with the issuing authority. */
  identityCheckConsent: true;
}

export interface CustomerKyc {
  status: VerificationStatus;
  reason: string | null;
  dateOfBirth: IsoDate | null;
  identityType: IdentityType | null;
  identityNumberMasked: string | null;
  address: string | null;
  submittedAt: IsoDateTime | null;
  reviewedAt: IsoDateTime | null;
}

export type VehicleDocumentType = 'registration' | 'insurance' | 'roadworthiness' | 'ownership' | 'photo';

export interface VehicleDocumentInput {
  type: VehicleDocumentType;
  fileId: Id;
  /** Required for insurance and roadworthiness. */
  expiresOn?: IsoDate;
}

export interface VehicleDocument {
  type: VehicleDocumentType;
  fileId: Id;
  expiresOn: IsoDate | null;
}

export interface VehicleRequest {
  make: string;
  model: string;
  year: number;
  colour: string;
  plateNumber: string;
  /** Passenger seats, without the driver's. */
  capacity: number;
  /** registration, insurance and roadworthiness are required. */
  documents: VehicleDocumentInput[];
}

/** Changing anything sends the vehicle back to `pending`. `documents` replaces the whole list. */
export type UpdateVehicleRequest = Partial<VehicleRequest>;

export interface Vehicle {
  id: Id;
  make: string;
  model: string;
  year: number;
  colour: string;
  plateNumber: string;
  capacity: number;
  status: VerificationStatus;
  reason: string | null;
  documents: VehicleDocument[];
  createdAt: IsoDateTime;
}

/** The plate number is only shown to passengers with a paid booking. */
export interface PublicVehicle {
  make: string;
  model: string;
  year: number;
  colour: string;
  verified: boolean;
}

export interface BankAccountRequest {
  /** From GET /banks. */
  bankCode: string;
  accountNumber: string;
}

export interface BankAccount {
  bankCode: string;
  bankName: string;
  accountNumberMasked: string;
  /** As the bank returned it. */
  accountName: string;
}

export interface Bank {
  code: string;
  name: string;
}

export interface DriverEarnings {
  /** Paid bookings whose journey is not completed yet. */
  pendingKobo: Kobo;
  onHoldKobo: Kobo;
  /** Completed, waiting for release or being sent. */
  readyKobo: Kobo;
  paidKobo: Kobo;
  settlements: Page<Settlement>;
}

export interface Settlement {
  id: Id;
  bookingId: Id;
  bookingReference: string;
  amountKobo: Kobo;
  status: SettlementStatus;
  note: string | null;
  createdAt: IsoDateTime;
  paidAt: IsoDateTime | null;
}

// ───────────────────────────── Trips ─────────────────────────────

export interface Place {
  name: string;
  lat?: number;
  lng?: number;
}

export interface TripStop {
  cityId: string;
  place: Place;
}

export interface CreateTripRequest {
  vehicleId: Id;
  originCityId: string;
  destinationCityId: string;
  pickup: Place;
  dropoff: Place;
  departureAt: IsoDateTime;
  estimatedArrivalAt: IsoDateTime;
  seats: number;
  farePerSeatKobo: Kobo;
  luggageAllowance?: string;
  notes?: string;
  stops?: TripStop[];
  /** Default "published". */
  status?: 'draft' | 'published';
}

/** With an active booking or hold, only seats, luggageAllowance and notes can change. */
export type UpdateTripRequest = Partial<Omit<CreateTripRequest, 'status'>>;

/** `from` and `to` are city ids. A big city also finds trips from or to its areas. On a long trip, an area also finds trips that only name its city. */
export interface TripSearchQuery extends PageQuery {
  from: string;
  to: string;
  date: IsoDate;
  /** Default 1. */
  seats?: number;
  maxFareKobo?: Kobo;
  /** HH:mm */
  departAfter?: string;
  /** HH:mm */
  departBefore?: string;
  minRating?: number;
  /** Vehicle make or model contains this. */
  vehicle?: string;
  /** Default "departure". */
  sort?: 'departure' | 'fare' | 'rating';
}

/** local: both ends are in or around the same big city, so the short-ride rules apply. */
export type TripScope = 'local' | 'intercity';

export interface Trip {
  id: Id;
  status: TripStatus;
  scope: TripScope;
  origin: City;
  destination: City;
  pickup: Place;
  dropoff: Place;
  stops: TripStop[];
  departureAt: IsoDateTime;
  estimatedArrivalAt: IsoDateTime;
  seatsTotal: number;
  /** Not held and not booked. */
  seatsAvailable: number;
  farePerSeatKobo: Kobo;
  /** The lowest opening offer allowed on this trip. */
  minOfferKobo: Kobo;
  luggageAllowance: string | null;
  notes: string | null;
  driver: PublicDriver;
  vehicle: PublicVehicle;
  startedAt: IsoDateTime | null;
  completedAt: IsoDateTime | null;
  cancelledAt: IsoDateTime | null;
  cancelReason: string | null;
  createdAt: IsoDateTime;
}

export interface ReasonRequest {
  reason: string;
}

/** Start may carry the driver's position. */
export interface StartTripRequest {
  location?: LocationInput;
}

export interface LocationInput {
  lat: number;
  lng: number;
  /** When the phone took the reading. */
  recordedAt: IsoDateTime;
}

export interface TripLocation {
  tripId: Id;
  lat: number;
  lng: number;
  /** Show this time; an old reading is not live tracking. */
  recordedAt: IsoDateTime;
}

export interface SosRequest {
  message?: string;
  lat?: number;
  lng?: number;
}

// ───────────────────────────── Negotiation ─────────────────────────────

export interface CreateNegotiationRequest {
  tripId: Id;
  seats: number;
  /** Per seat, whole naira. */
  amountPerSeatKobo: Kobo;
}

export interface OfferRequest {
  amountPerSeatKobo: Kobo;
}

export type Party = 'passenger' | 'driver';

export interface Offer {
  id: Id;
  /** 0 is the opening offer; 1 to maxCounterOffers are counteroffers. */
  round: number;
  by: Party;
  amountPerSeatKobo: Kobo;
  status: 'open' | 'countered' | 'accepted' | 'declined' | 'expired';
  createdAt: IsoDateTime;
}

export interface Negotiation {
  id: Id;
  status: NegotiationStatus;
  trip: Trip;
  passenger: PublicUser;
  seats: number;
  /** Which side the signed-in user is on. */
  myRole: Party;
  /** Who must answer; null when closed. */
  turn: Party | null;
  currentAmountPerSeatKobo: Kobo;
  countersUsed: number;
  countersLeft: number;
  expiresAt: IsoDateTime | null;
  /** What the signed-in user can do now. Draw buttons from this. */
  can: {
    accept: boolean;
    decline: boolean;
    /** The allowed range, both ends included, or null. */
    counter: { minKobo: Kobo; maxKobo: Kobo } | null;
  };
  /** Oldest first. */
  offers: Offer[];
  bookingId: Id | null;
  createdAt: IsoDateTime;
}

export interface AcceptNegotiationResponse {
  negotiation: Negotiation;
  booking: Booking;
}

// ───────────────────────────── Bookings ─────────────────────────────

/** Books at the listed fare, without negotiating. */
export interface CreateBookingRequest {
  tripId: Id;
  seats: number;
}

export interface Booking {
  id: Id;
  /** For people, for example "R2G-7K2M9QXA". */
  reference: string;
  status: BookingStatus;
  myRole: Party;
  trip: Trip;
  passenger: PublicUser;
  negotiationId: Id | null;
  seats: number;
  farePerSeatKobo: Kobo;
  fareTotalKobo: Kobo;
  feeKobo: Kobo;
  /** What the passenger pays. */
  totalKobo: Kobo;
  refundedKobo: Kobo;
  /** Already covered from the wallet. `totalKobo` less this is what the card pays. */
  fromWalletKobo: Kobo;
  /** While the seats are held for payment. */
  payBefore: IsoDateTime | null;
  /** Passenger only, once paid. Read out to the driver at pickup. */
  boardingCode: string | null;
  /** Passenger only, once paid. */
  plateNumber: string | null;
  confirmedAt: IsoDateTime | null;
  checkedInAt: IsoDateTime | null;
  driverCompletedAt: IsoDateTime | null;
  passengerConfirmedAt: IsoDateTime | null;
  completedAt: IsoDateTime | null;
  cancelledAt: IsoDateTime | null;
  cancelReason: string | null;
  can: {
    pay: boolean;
    cancel: boolean;
    /** Driver. */
    checkIn: boolean;
    /** Driver. */
    markNoShow: boolean;
    /** Passenger. */
    confirmArrival: boolean;
    dispute: boolean;
    review: boolean;
    message: boolean;
  };
  createdAt: IsoDateTime;
}

/** GET /bookings/:id/cancellation: shown before the user confirms. */
export interface CancellationPreview {
  refundKobo: Kobo;
  keptKobo: Kobo;
  explanation: string;
}

export interface CancelBookingRequest {
  reason: string;
  /** "wallet" turns the card's part of the refund into wallet balance at once. Default "original". */
  refundTo?: 'original' | 'wallet';
}

export interface CheckInRequest {
  code: string;
}

export interface DisputeRequest {
  description: string;
  evidenceFileIds?: Id[];
}

export interface Message {
  id: Id;
  bookingId: Id;
  by: Party;
  body: string;
  createdAt: IsoDateTime;
}

export interface ReviewRequest {
  /** 1 to 5. */
  rating: number;
  comment?: string;
}

export interface Review {
  id: Id;
  bookingId: Id;
  reviewer: PublicUser;
  rating: number;
  comment: string | null;
  createdAt: IsoDateTime;
}

// ───────────────────────────── Payments ─────────────────────────────

export interface InitializePaymentRequest {
  bookingId: Id;
  /** Spend wallet credit, then balance, first. The card pays the rest. */
  useWallet?: boolean;
  /** Where checkout returns to: the phone app (default) or the website. */
  client?: 'app' | 'web';
}

export interface InitializePaymentResponse {
  payment: Payment;
  /**
   * Open in a browser or web view. The redirect afterwards proves nothing: ask GET /payments/:reference.
   * Empty when the wallet paid for everything and the booking is already confirmed.
   */
  checkoutUrl: string;
}

export interface Payment {
  id: Id;
  /** Unique per attempt. */
  reference: string;
  bookingId: Id;
  gateway: 'paystack' | 'sandbox' | 'wallet';
  amountKobo: Kobo;
  currency: 'NGN';
  status: PaymentStatus;
  refundedKobo: Kobo;
  failureReason: string | null;
  paidAt: IsoDateTime | null;
  createdAt: IsoDateTime;
}

export interface Receipt {
  bookingReference: string;
  paymentReference: string;
  passengerName: string;
  route: string;
  departureAt: IsoDateTime;
  seats: number;
  farePerSeatKobo: Kobo;
  fareTotalKobo: Kobo;
  feeKobo: Kobo;
  totalKobo: Kobo;
  refundedKobo: Kobo;
  paidAt: IsoDateTime;
}

// ───────────────────────────── Wallet ─────────────────────────────

/**
 * Balance is the customer's own money: top-ups, and refunds they chose to keep here. Credit is a gift
 * from Ride2Geda, and can expire. Both pay for bookings; neither can be withdrawn.
 */
export interface MyWallet {
  balanceKobo: Kobo;
  creditKobo: Kobo;
  status: 'active' | 'frozen';
  /** The most the balance may hold; higher after KYC. */
  limitKobo: Kobo;
  entries: Page<WalletEntry>;
}

export type WalletEntryType =
  | 'top_up'
  | 'refund'
  | 'goodwill_credit'
  | 'promo_credit'
  | 'credit_expired'
  | 'booking_payment'
  | 'booking_released'
  | 'adjustment';

export interface WalletEntry {
  id: Id;
  type: WalletEntryType;
  bucket: 'balance' | 'credit';
  /** Negative when spent. */
  amountKobo: Kobo;
  /** What that bucket holds after this entry. */
  balanceAfterKobo: Kobo;
  bookingId: Id | null;
  note: string | null;
  expiresOn: IsoDate | null;
  createdAt: IsoDateTime;
}

export interface TopUpRequest {
  amountKobo: Kobo;
  /** As in InitializePaymentRequest. */
  client?: 'app' | 'web';
}

export interface TopUp {
  reference: string;
  amountKobo: Kobo;
  status: 'pending' | 'successful' | 'failed';
  createdAt: IsoDateTime;
}

export interface TopUpResponse {
  topUp: TopUp;
  checkoutUrl: string;
}

export interface RedeemRequest {
  code: string;
}

// ───────────────────────────── Notifications and support ─────────────────────────────

export type NotificationType =
  | 'offer_received'
  | 'offer_countered'
  | 'offer_accepted'
  | 'offer_declined'
  | 'offer_expired'
  | 'booking_awaiting_payment'
  | 'booking_confirmed'
  | 'booking_expired'
  | 'booking_cancelled'
  | 'booking_refunded'
  | 'trip_updated'
  | 'trip_cancelled'
  | 'trip_started'
  | 'trip_completed'
  | 'journey_completed'
  | 'message_received'
  | 'driver_status_changed'
  | 'vehicle_status_changed'
  | 'payout_paid'
  | 'ticket_updated'
  | 'kyc_status_changed'
  | 'wallet_changed'
  | 'announcement';

export interface Notification {
  id: Id;
  type: NotificationType;
  title: string;
  body: string;
  /** For opening the right screen. */
  data: { tripId?: Id; negotiationId?: Id; bookingId?: Id; vehicleId?: Id; ticketId?: Id };
  readAt: IsoDateTime | null;
  createdAt: IsoDateTime;
}

export interface NotificationList extends Page<Notification> {
  unread: number;
}

export interface RegisterDeviceRequest {
  token: string;
  platform: 'android' | 'ios';
}

export interface CreateTicketRequest {
  category: Exclude<TicketCategory, 'sos' | 'dispute'>;
  subject: string;
  description: string;
  bookingId?: Id;
  tripId?: Id;
  evidenceFileIds?: Id[];
}

export interface Ticket {
  id: Id;
  /** For people, for example "T-1042". */
  reference: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  subject: string;
  description: string;
  bookingId: Id | null;
  tripId: Id | null;
  evidenceFileIds: Id[];
  resolution: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

// ───────────────────────────── Real time ─────────────────────────────

/** Socket.IO, namespace /realtime, connect with `auth: { token: accessToken }`. */
export interface RealtimeEvents {
  'negotiation.updated': { negotiationId: Id; status: NegotiationStatus };
  'booking.updated': { bookingId: Id; status: BookingStatus };
  'trip.updated': { tripId: Id; status: TripStatus };
  'trip.location': TripLocation;
  'message.created': Message;
  'notification.created': Notification;
}

// ───────────────────────────── Admin ─────────────────────────────

/** super_admin can do everything. See the table in API.md for the others. */
export type AdminRole = 'super_admin' | 'verifier' | 'support' | 'finance';

export interface AdminLoginRequest {
  email: string;
  password: string;
  /** Six digits. Send it after a first try answers TWO_STEP_REQUIRED. */
  code?: string;
}

export interface Admin {
  id: Id;
  name: string;
  email: string;
  role: AdminRole;
  active: boolean;
  twoStep: boolean;
  lastLoginAt: IsoDateTime | null;
  createdAt: IsoDateTime;
}

export interface AdminSession {
  accessToken: string;
  /** 8 hours. There is no admin refresh token: sign in again. */
  accessTokenExpiresAt: IsoDateTime;
  admin: Admin;
}

export interface CreateAdminRequest {
  name: string;
  email: string;
  /** At least 12 characters. */
  password: string;
  role: AdminRole;
}

export interface UpdateAdminRequest {
  name?: string;
  role?: AdminRole;
  active?: boolean;
  password?: string;
  /** For an admin who lost their phone. */
  resetTwoStep?: true;
}

export interface AdminOverview {
  users: number;
  verifiedDrivers: number;
  trips: Record<TripStatus, number>;
  bookings: Record<BookingStatus, number>;
  /** Successful payments less refunds. */
  collectedKobo: Kobo;
  /** Booking fees on paid bookings, less fees refunded. */
  feeRevenueKobo: Kobo;
  alerts: {
    driversToReview: number;
    vehiclesToReview: number;
    openTickets: number;
    openSos: number;
    disputedBookings: number;
    settlementsReady: number;
    refundsNeedingReview: number;
    kycToReview: number;
    companiesToReview: number;
    approvalsWaiting: number;
    openChargebacks: number;
    openRiskFlags: number;
  };
}

/** Every admin list takes page, pageSize, `q` (free text) and `status`. */
export interface AdminListQuery extends PageQuery {
  q?: string;
  status?: string;
}

export interface AdminUserRow {
  id: Id;
  legalName: string;
  phone: string;
  email: string | null;
  status: 'active' | 'suspended';
  driverStatus: VerificationStatus;
  rating: number | null;
  createdAt: IsoDateTime;
}

/** GET /admin/users/:id, for passengers and drivers alike. */
export interface AdminUserDetail extends AdminUserRow {
  phoneVerified: boolean;
  photoFileId: Id | null;
  emergencyContact: EmergencyContact | null;
  statusReason: string | null;
  driver: DriverVerification;
  vehicles: Vehicle[];
  bankAccount: BankAccount | null;
  kyc: CustomerKyc;
  wallet: Pick<Wallet, 'id' | 'balanceKobo' | 'creditKobo' | 'status'> | null;
  counts: { bookings: number; completedBookings: number; trips: number; completedTrips: number; tickets: number };
}

export interface AdminVehicle extends Vehicle {
  owner: AdminPerson;
}

export interface AdminPerson {
  id: Id;
  legalName: string;
  phone: string;
}

/** approve needs no reason; the others do. */
export interface VerificationDecisionRequest {
  decision: 'approve' | 'reject' | 'request_update' | 'suspend';
  reason?: string;
}

export interface AdminTrip extends Omit<Trip, 'driver' | 'vehicle'> {
  driver: AdminPerson;
  vehicle: Pick<Vehicle, 'id' | 'make' | 'model' | 'year' | 'colour' | 'plateNumber' | 'status'>;
}

export interface AdminTripDetail extends AdminTrip {
  bookings: AdminBooking[];
  lastLocation: TripLocation | null;
}

export interface AdminNegotiation {
  id: Id;
  status: NegotiationStatus;
  tripId: Id;
  route: string;
  departureAt: IsoDateTime;
  passenger: AdminPerson;
  driver: AdminPerson;
  seats: number;
  listedFarePerSeatKobo: Kobo;
  currentAmountPerSeatKobo: Kobo;
  countersUsed: number;
  expiresAt: IsoDateTime | null;
  bookingId: Id | null;
  /** Always filled. */
  offers: Offer[];
  createdAt: IsoDateTime;
}

export interface AdminBooking {
  id: Id;
  reference: string;
  status: BookingStatus;
  tripId: Id;
  route: string;
  departureAt: IsoDateTime;
  passenger: AdminPerson;
  driver: AdminPerson;
  negotiationId: Id | null;
  seats: number;
  farePerSeatKobo: Kobo;
  fareTotalKobo: Kobo;
  feeKobo: Kobo;
  totalKobo: Kobo;
  refundedKobo: Kobo;
  fromWalletKobo: Kobo;
  payBefore: IsoDateTime | null;
  confirmedAt: IsoDateTime | null;
  checkedInAt: IsoDateTime | null;
  driverCompletedAt: IsoDateTime | null;
  passengerConfirmedAt: IsoDateTime | null;
  completedAt: IsoDateTime | null;
  cancelledAt: IsoDateTime | null;
  cancelReason: string | null;
  createdAt: IsoDateTime;
}

export interface AdminBookingDetail extends AdminBooking {
  payments: Payment[];
  refunds: Refund[];
  settlement: Settlement | null;
  tickets: Ticket[];
  /** Every status change, oldest first. */
  history: BookingEvent[];
}

export interface BookingEvent {
  status: BookingStatus;
  actor: 'passenger' | 'driver' | 'admin' | 'system';
  note: string | null;
  createdAt: IsoDateTime;
}

export interface ResolveDisputeRequest {
  /** complete: the driver is paid. refund: refundKobo goes back, the driver gets the rest of the fare. */
  outcome: 'complete' | 'refund';
  /** Needed for "refund". At most what the passenger paid. */
  refundKobo?: Kobo;
  note: string;
}

export interface AdminPayment extends Payment {
  bookingReference: string;
  passenger: AdminPerson;
}

export interface AdminPaymentDetail extends AdminPayment {
  refunds: Refund[];
  /** A refund above `refundApprovalAboveKobo` that waits for a second admin. */
  waitingApproval: Approval | null;
}

export interface Refund {
  id: Id;
  paymentId: Id;
  amountKobo: Kobo;
  to: 'original' | 'wallet';
  status: RefundStatus;
  reason: string;
  createdAt: IsoDateTime;
  processedAt: IsoDateTime | null;
}

export interface AdminRefundRequest {
  /** Leave out to refund everything that is left. */
  amountKobo?: Kobo;
  reason: string;
  /** Default "original". */
  to?: 'original' | 'wallet';
}

/** For a refund in needs_review, after checking the gateway's own dashboard. */
export interface ResolveRefundRequest {
  /** refunded: the gateway did it. retry: it did not, send it again. */
  outcome: 'refunded' | 'retry';
}

export interface AdminSettlement extends Settlement {
  driver: AdminPerson;
  bankAccount: BankAccount | null;
  gatewayReference: string | null;
  failureReason: string | null;
}

export interface LedgerEntry {
  id: Id;
  type: 'payment' | 'refund' | 'payout' | 'top_up' | 'chargeback';
  /** Money in is positive, money out is negative. Wallet spending moves no money, so it is not here. */
  amountKobo: Kobo;
  /** Null for a wallet top-up. */
  bookingId: Id | null;
  bookingReference: string | null;
  /** Payment, refund or payout reference. */
  reference: string;
  createdAt: IsoDateTime;
}

/** GET /admin/reconciliation?from&to: every difference should be 0. */
export interface Reconciliation {
  from: IsoDate;
  to: IsoDate;
  paymentsKobo: Kobo;
  refundsKobo: Kobo;
  payoutsKobo: Kobo;
  topUpsKobo: Kobo;
  chargebacksKobo: Kobo;
  /** Payments and top-ups less refunds, payouts and lost chargebacks. */
  balanceKobo: Kobo;
  /** What all wallets hold today; balance is owed to customers. */
  walletBalanceKobo: Kobo;
  walletCreditKobo: Kobo;
  /** Wallets whose entries do not add up to what they hold. Should be empty. */
  walletDifferences: { walletId: Id; entriesKobo: Kobo; walletKobo: Kobo }[];
  differences: { bookingId: Id; bookingReference: string; ledgerKobo: Kobo; expectedKobo: Kobo }[];
}

export interface AdminTicket extends Ticket {
  user: AdminPerson | null;
  assignedTo: Pick<Admin, 'id' | 'name'> | null;
  /** SOS only. */
  location: { lat: number; lng: number } | null;
}

export interface AdminTicketDetail extends AdminTicket {
  notes: { id: Id; adminName: string; body: string; createdAt: IsoDateTime }[];
}

export interface UpdateTicketRequest {
  status?: TicketStatus;
  priority?: TicketPriority;
  assignedToId?: Id | null;
  /** Required when resolving; the user sees it. */
  resolution?: string;
}

export interface TicketNoteRequest {
  /** Admins only see these. */
  body: string;
}

/** GET /admin/analytics?from&to */
export interface Analytics {
  from: IsoDate;
  to: IsoDate;
  /** Percentages are 0 to 100 with one decimal, null when there is nothing to divide by. */
  kpis: {
    registeredDrivers: number;
    verifiedDrivers: number;
    publishedTrips: number;
    passengerOffers: number;
    negotiationSuccessPercent: number | null;
    bookingConversionPercent: number | null;
    tripCompletionPercent: number | null;
    cancellationPercent: number | null;
    averageSeatFareKobo: Kobo | null;
    platformRevenueKobo: Kobo;
    repeatBookingPercent: number | null;
  };
  byRoute: {
    originCityId: string;
    destinationCityId: string;
    route: string;
    trips: number;
    negotiations: number;
    paidBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    revenueKobo: Kobo;
  }[];
  byDay: { date: IsoDate; trips: number; offers: number; paidBookings: number; collectedKobo: Kobo; feeKobo: Kobo }[];
}

/** GET and PATCH /admin/settings. PATCH takes any subset. New values apply to new offers and bookings only. */
export interface Settings {
  feeType: 'fixed' | 'percent';
  feeFixedKobo: Kobo;
  feePercent: number;
  maxCounterOffers: number;
  minOfferPercent: number;
  offerExpiryMinutes: number;
  paymentWindowMinutes: number;
  maxNegotiationsPerTrip: number;
  cancelFullRefundHoursBefore: number;
  cancelLateRefundPercent: number;
  cancelFeeRefundable: boolean;
  noShowGraceMinutes: number;
  /** After the driver completes, silence from the passenger for this long counts as confirmed. */
  completionTimeoutHours: number;
  /** The same rules for short rides in and around one city. */
  localFeeType: 'fixed' | 'percent';
  localFeeFixedKobo: Kobo;
  localFeePercent: number;
  localMinOfferPercent: number;
  localOfferExpiryMinutes: number;
  localPaymentWindowMinutes: number;
  localCancelFullRefundHoursBefore: number;
  localCancelLateRefundPercent: number;
  localCancelFeeRefundable: boolean;
  localNoShowGraceMinutes: number;
  customerKycRequired: boolean;
  /** Refuse a selfie that did not come from a liveness check, for passengers and drivers. */
  livenessRequired: boolean;
  webLiveness: WebLiveness;
  /** Check a NIN with the provider as soon as it is submitted, when the person agreed. */
  autoNinCheck: boolean;
  /** Off until the licence question for holding customers' money is answered. */
  walletTopUpsEnabled: boolean;
  walletLimitKobo: Kobo;
  walletLimitVerifiedKobo: Kobo;
  /** A larger admin refund needs a second admin. */
  refundApprovalAboveKobo: Kobo;
}

export interface AuditEntry {
  id: Id;
  admin: Pick<Admin, 'id' | 'name'> | null;
  /** For example "driver.approve", "settings.update". */
  action: string;
  targetType: string;
  targetId: string | null;
  detail: Record<string, unknown>;
  ip: string | null;
  createdAt: IsoDateTime;
}

// ───────────────────────────── Admin: KYC and identity checks ─────────────────────────────

export type KycSubjectType = 'customer' | 'driver' | 'company';

/** face_match compares the selfie with the photo held for the NIN, id_photo with the photo on the ID the person sent. */
export type IdentityCheckType = 'nin' | 'driving_licence' | 'face_match' | 'id_photo' | 'cac' | 'bank_account' | 'liveness';
/** A liveness check needs the person in front of their own camera, so an admin cannot run it. */
export type RunnableCheckType = Exclude<IdentityCheckType, 'liveness'>;
/** unavailable: there is no clear answer. It is neither a pass nor a mismatch. */
export type IdentityCheckStatus = 'passed' | 'mismatch' | 'not_found' | 'unavailable';

export interface IdentityCheck {
  id: Id;
  type: IdentityCheckType;
  status: IdentityCheckStatus;
  /** "test" until a real provider is connected; its answers mean nothing. */
  provider: string;
  providerReference: string | null;
  /** Only whether a field agrees; what the provider holds is never stored or shown. */
  comparisons: { field: string; result: 'match' | 'partial' | 'mismatch' }[];
  /** An admin's name, or "Automatic". */
  runBy: string;
  createdAt: IsoDateTime;
}

export interface KycCase {
  /** "driver_<user id>", "customer_<user id>" or "company_<company id>". */
  id: string;
  subjectType: KycSubjectType;
  subjectId: Id;
  name: string;
  phone: string;
  status: VerificationStatus;
  submittedAt: IsoDateTime;
  assignedTo: Pick<Admin, 'id' | 'name'> | null;
  /** The latest of each type. */
  checks: IdentityCheck[];
}

export interface KycCaseDetail extends KycCase {
  reason: string | null;
  dateOfBirth: IsoDate | null;
  identityType: IdentityType | null;
  identityNumberMasked: string | null;
  licenceNumber: string | null;
  address: string | null;
  /** RC number, for a company. */
  rcNumber: string | null;
  /** When the person agreed to checks. Always null for a company, whose registration is public. */
  consentAt: IsoDateTime | null;
  documents: { type: string; fileId: Id; expiresOn: IsoDate | null }[];
  /** Other accounts that gave the same identity number. */
  sameIdentity: AdminPerson[];
  /** Which checks can be run on this case. */
  availableChecks: RunnableCheckType[];
  /** Every run, newest first. */
  checkHistory: IdentityCheck[];
  /** How the selfie on this case was taken. Null when it did not come from a liveness check, and for a company. */
  liveness: LivenessReview | null;
}

/** Why our own check left it to a person. */
export type LivenessDoubt = 'movement_unclear' | 'maybe_different_people' | 'maybe_print_or_screen';

export interface LivenessReview {
  id: Id;
  status: 'passed' | 'unavailable';
  /** Empty when it passed, and when the check could not run. */
  doubts: LivenessDoubt[];
  /** A check on the website is easier to fool, so look closer. */
  source: 'app' | 'web';
  /** "ride2geda" is our own check. "test" means nothing. */
  provider: string;
  providerReference: string | null;
  takenAt: IsoDateTime;
  /** When the person agreed to the face check. */
  consentAt: IsoDateTime;
  /** Open with GET /admin/files/:id. `fileId` is null once the photos are deleted. */
  photos: { step: LivenessStep; fileId: Id | null }[];
  photosDeletedOn: IsoDate;
  /** This person's failed tries in the last 30 days. */
  failedTries: number;
}

export interface RunCheckRequest {
  type: RunnableCheckType;
}

export interface AssignRequest {
  /** Null to unassign. */
  adminId: Id | null;
}

// ───────────────────────────── Admin: companies, buses, terminals, schedules ─────────────────────────────

/** Records only: no bus seat is sold yet. */
export type CompanyDocumentType = 'cac_certificate' | 'tax_certificate' | 'operating_licence' | 'insurance' | 'other';

export interface CompanyRequest {
  name: string;
  /** Corporate Affairs Commission number. */
  rcNumber: string;
  phone: string;
  email: string;
  cityId: string;
  address: string;
  contactName: string;
  directors?: { name: string; phone?: string }[];
  /** Upload with POST /admin/files first. Replaces the whole list. */
  documents?: { type: CompanyDocumentType; fileId: Id; expiresOn?: IsoDate }[];
}

export interface Company {
  id: Id;
  name: string;
  rcNumber: string;
  status: VerificationStatus;
  phone: string;
  email: string;
  city: City;
  counts: { buses: number; drivers: number; terminals: number; schedules: number };
  createdAt: IsoDateTime;
}

export interface CompanyDetail extends Company {
  reason: string | null;
  address: string;
  contactName: string;
  directors: { name: string; phone?: string }[];
  documents: { type: CompanyDocumentType; fileId: Id; expiresOn: IsoDate | null }[];
  kycCaseId: string;
  drivers: AdminPerson[];
}

export type ServiceStatus = 'in_service' | 'maintenance' | 'retired';

export interface BusRequest {
  companyId: Id;
  plateNumber: string;
  make: string;
  model: string;
  year: number;
  seats: number;
  airConditioned: boolean;
  insuranceExpiresOn: IsoDate;
  roadworthinessExpiresOn: IsoDate;
}

export type UpdateBusRequest = Partial<Omit<BusRequest, 'companyId'>> & { service?: ServiceStatus };

export interface Bus {
  id: Id;
  company: { id: Id; name: string };
  plateNumber: string;
  make: string;
  model: string;
  year: number;
  seats: number;
  airConditioned: boolean;
  verification: VerificationStatus;
  reason: string | null;
  service: ServiceStatus;
  insuranceExpiresOn: IsoDate;
  roadworthinessExpiresOn: IsoDate;
  createdAt: IsoDateTime;
}

export interface TerminalRequest {
  name: string;
  cityId: string;
  address: string;
  lat?: number;
  lng?: number;
  phone?: string;
  /** HH:mm */
  opensAt: string;
  /** HH:mm */
  closesAt: string;
  companyIds: Id[];
  active?: boolean;
}

export interface Terminal {
  id: Id;
  name: string;
  city: City;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  opensAt: string;
  closesAt: string;
  active: boolean;
  companies: { id: Id; name: string }[];
  createdAt: IsoDateTime;
}

export interface ScheduleRequest {
  companyId: Id;
  fromTerminalId: Id;
  toTerminalId: Id;
  busId?: Id | null;
  /** 1 Monday to 7 Sunday. */
  days: number[];
  /** HH:mm */
  departsAt: string;
  durationMinutes: number;
  farePerSeatKobo: Kobo;
  active?: boolean;
}

export interface Schedule {
  id: Id;
  company: { id: Id; name: string };
  from: { id: Id; name: string; city: City };
  to: { id: Id; name: string; city: City };
  bus: { id: Id; plateNumber: string } | null;
  days: number[];
  departsAt: string;
  durationMinutes: number;
  farePerSeatKobo: Kobo;
  active: boolean;
  createdAt: IsoDateTime;
}

/** GET /admin/expiring?days: documents that expire within so many days, or already have. Soonest first. */
export interface ExpiringDocument {
  kind: 'driving_licence' | 'vehicle_insurance' | 'vehicle_roadworthiness' | 'bus_insurance' | 'bus_roadworthiness' | 'company_document';
  expiresOn: IsoDate;
  /** What to open: a user, vehicle, bus or company. */
  targetType: 'user' | 'vehicle' | 'bus' | 'company';
  targetId: Id;
  /** For example "Musa Abdullahi" or "ABC123XY, Toyota Camry". */
  name: string;
}

// ───────────────────────────── Admin: customers and drivers ─────────────────────────────

export interface CustomerRow {
  id: Id;
  legalName: string;
  phone: string;
  email: string | null;
  status: 'active' | 'suspended';
  kycStatus: VerificationStatus;
  isDriver: boolean;
  /** Paid bookings. */
  bookings: number;
  /** Paid, less refunds. */
  spentKobo: Kobo;
  walletKobo: Kobo;
  lastBookingAt: IsoDateTime | null;
  createdAt: IsoDateTime;
}

export interface DriverRow {
  id: Id;
  legalName: string;
  phone: string;
  status: 'active' | 'suspended';
  driverStatus: VerificationStatus;
  rating: number | null;
  reviewCount: number;
  vehicles: number;
  /** Null for a private driver. */
  company: { id: Id; name: string } | null;
  completedTrips: number;
  cancelledTrips: number;
  earnedKobo: Kobo;
  licenceExpiresOn: IsoDate;
  lastTripAt: IsoDateTime | null;
  submittedAt: IsoDateTime;
}

export interface RecordNote {
  id: Id;
  adminName: string;
  body: string;
  createdAt: IsoDateTime;
}

// ───────────────────────────── Admin: tracking ─────────────────────────────

export type TripAlert =
  /** Past departure and not started. */
  | 'late_start'
  /** Past the estimated arrival and not completed. */
  | 'overdue'
  /** No location for 15 minutes while under way. */
  | 'signal_lost'
  | 'sos';

export interface TrackedTrip {
  tripId: Id;
  route: string;
  status: TripStatus;
  driver: AdminPerson;
  plateNumber: string;
  vehicle: string;
  departureAt: IsoDateTime;
  estimatedArrivalAt: IsoDateTime;
  startedAt: IsoDateTime | null;
  origin: { name: string; lat: number; lng: number };
  destination: { name: string; lat: number; lng: number };
  passengersAboard: number;
  passengersExpected: number;
  lastLocation: { lat: number; lng: number; recordedAt: IsoDateTime } | null;
  /** Straight-line progress from origin to destination, 0 to 100. Null without a location. */
  progressPercent: number | null;
  alerts: TripAlert[];
  openSosTicketId: Id | null;
}

/** Oldest first. Kept for 30 days. */
export type Trail = { lat: number; lng: number; recordedAt: IsoDateTime }[];

/** One line of a booking's or a trip's story, oldest first. */
export interface TimelineEntry {
  at: IsoDateTime;
  kind: 'offer' | 'booking' | 'payment' | 'refund' | 'payout' | 'trip' | 'ticket' | 'review';
  title: string;
  detail: string | null;
}

/** Socket.IO, namespace /admin-realtime, `auth: { token }` with an admin token. */
export interface AdminRealtimeEvents {
  'trip.location': TripLocation;
  'trip.updated': { tripId: Id; status: TripStatus };
  'booking.updated': { bookingId: Id; status: BookingStatus };
  'ticket.created': { ticketId: Id; category: TicketCategory; priority: TicketPriority; subject: string };
}

// ───────────────────────────── Admin: wallets, approvals, promotions ─────────────────────────────

/** One per user, made at first use. A user who also drives still has one; drivers' earnings are settlements. */
export interface Wallet {
  id: Id;
  owner: AdminPerson;
  balanceKobo: Kobo;
  creditKobo: Kobo;
  status: 'active' | 'frozen';
  statusReason: string | null;
  createdAt: IsoDateTime;
}

export interface WalletsSummary {
  wallets: number;
  frozen: number;
  balanceKobo: Kobo;
  creditKobo: Kobo;
}

/** Asks for a change; a second admin has to approve it. */
export interface WalletChangeRequest {
  bucket: 'balance' | 'credit';
  /** Negative to take away. */
  amountKobo: Kobo;
  /** The customer sees this. */
  note: string;
  /** Credit only. */
  expiresOn?: IsoDate;
}

export interface Approval {
  id: Id;
  type: 'wallet_change' | 'refund';
  summary: string;
  amountKobo: Kobo;
  targetType: 'wallet' | 'payment';
  targetId: Id;
  reason: string;
  status: 'waiting' | 'approved' | 'declined';
  requestedBy: Pick<Admin, 'id' | 'name'>;
  decidedBy: Pick<Admin, 'id' | 'name'> | null;
  decisionNote: string | null;
  createdAt: IsoDateTime;
  decidedAt: IsoDateTime | null;
}

/** A code customers redeem once for wallet credit. */
export interface PromotionRequest {
  /** 4 to 20 letters and digits. */
  code: string;
  description: string;
  creditKobo: Kobo;
  /** How long the credit lasts after it is redeemed. */
  creditValidDays: number;
  startsAt: IsoDateTime;
  endsAt: IsoDateTime;
  /** Null for no limit. */
  usageLimit: number | null;
  /** Only for customers who have never paid for a booking. */
  newCustomersOnly: boolean;
}

export type UpdatePromotionRequest = Partial<Pick<PromotionRequest, 'description' | 'endsAt' | 'usageLimit'>> & { active?: boolean };

export interface Promotion extends PromotionRequest {
  id: Id;
  used: number;
  active: boolean;
  createdAt: IsoDateTime;
}

// ───────────────────────────── Admin: chargebacks and payments summary ─────────────────────────────

export type ChargebackStatus = 'needs_response' | 'submitted' | 'won' | 'lost';

/** Opened by the gateway. The answer itself is given in the gateway's dashboard; this keeps track. */
export interface Chargeback {
  id: Id;
  paymentId: Id;
  bookingId: Id;
  bookingReference: string;
  passenger: AdminPerson;
  amountKobo: Kobo;
  reason: string | null;
  status: ChargebackStatus;
  respondBy: IsoDateTime | null;
  note: string | null;
  createdAt: IsoDateTime;
}

export interface UpdateChargebackRequest {
  /** "lost" takes the money out of the ledger. won and lost are final. */
  status: Exclude<ChargebackStatus, 'needs_response'>;
  note?: string;
}

/** GET /admin/payments/summary?from&to. Card payments, except where it says wallet. */
export interface PaymentsSummary {
  from: IsoDate;
  to: IsoDate;
  attempts: number;
  successful: number;
  failed: number;
  successPercent: number | null;
  collectedKobo: Kobo;
  refundedKobo: Kobo;
  paidOutKobo: Kobo;
  topUpsKobo: Kobo;
  /** Spent from wallets on bookings, less what was given back. */
  walletBalanceSpentKobo: Kobo;
  walletCreditSpentKobo: Kobo;
  feesKobo: Kobo;
  byDay: { date: IsoDate; collectedKobo: Kobo; refundedKobo: Kobo; paidOutKobo: Kobo }[];
  failureReasons: { reason: string; count: number }[];
}

export interface ReleaseManyRequest {
  /** At most 50. */
  ids: Id[];
}

export interface ReleaseManyResponse {
  results: { id: Id; settlement: AdminSettlement | null; error: string | null }[];
}

// ───────────────────────────── Admin: analytics, safety, administration ─────────────────────────────

/** GET /admin/analytics/advanced?from&to */
export interface AdvancedAnalytics {
  from: IsoDate;
  to: IsoDate;
  /** The same length of time just before, to compare with. */
  previous: { from: IsoDate; to: IsoDate };
  headline: {
    name: 'new_customers' | 'active_customers' | 'active_drivers' | 'paid_bookings' | 'collected' | 'fees';
    /** Kobo for collected and fees. Collected is after refunds; in PaymentsSummary it is before them. */
    value: number;
    previous: number;
  }[];
  /** Of negotiations opened in the period. */
  funnel: { negotiations: number; accepted: number; paid: number; completed: number };
  /** Seats sold out of seats offered, on trips that departed in the period. */
  seatFillPercent: number | null;
  /** How far below the listed fare negotiated fares end, on average. */
  averageDiscountPercent: number | null;
  /** Paid bookings by when they were paid, Nigerian time. weekday: 1 Monday to 7 Sunday. */
  heatmap: { weekday: number; hour: number; bookings: number }[];
  topCustomers: { customer: AdminPerson; bookings: number; spentKobo: Kobo }[];
  topDrivers: { driver: AdminPerson; completedTrips: number; seatsSold: number; faresKobo: Kobo; rating: number | null }[];
  /** Customers by the month they first paid, and how many paid again so many months later. */
  retention: { month: string; customers: number; returned: number[] }[];
  cancellations: { by: 'passenger' | 'driver' | 'admin' | 'system'; count: number }[];
}

export interface AdminReview {
  id: Id;
  bookingId: Id;
  reviewer: AdminPerson;
  reviewee: AdminPerson;
  rating: number;
  comment: string | null;
  /** Hidden reviews do not show in the app and do not count in the rating. */
  hidden: boolean;
  hiddenReason: string | null;
  createdAt: IsoDateTime;
}

export type RiskKind =
  | 'shared_identity'
  | 'shared_bank_account'
  | 'identity_mismatch'
  | 'many_cancellations'
  | 'many_no_shows'
  | 'failed_payments'
  | 'failed_liveness';

/** Raised by a job every hour. A flag restricts nobody; a person decides. */
export interface RiskFlag {
  id: Id;
  kind: RiskKind;
  user: AdminPerson;
  detail: string;
  severity: TicketPriority;
  status: 'open' | 'cleared' | 'confirmed';
  decidedBy: Pick<Admin, 'id' | 'name'> | null;
  decisionNote: string | null;
  createdAt: IsoDateTime;
}

export interface AnnouncementRequest {
  title: string;
  body: string;
  audience: 'everyone' | 'customers' | 'drivers';
}

export interface Announcement extends AnnouncementRequest {
  id: Id;
  sentBy: string;
  recipients: number;
  sentAt: IsoDateTime;
}

/** GET /admin/search?q, at least 2 characters. Only what the admin's role may open. */
export interface SearchHit {
  type: 'user' | 'booking' | 'trip' | 'vehicle' | 'company' | 'bus' | 'terminal' | 'ticket' | 'payment';
  id: Id;
  title: string;
  detail: string;
}

export type ChangedRecord =
  | 'user'
  | 'driver'
  | 'customer_kyc'
  | 'vehicle'
  | 'trip'
  | 'booking'
  | 'settlement'
  | 'company'
  | 'bus'
  | 'terminal'
  | 'schedule'
  | 'promotion'
  | 'admin'
  | 'settings';

/** Written by the database itself, so no change to these records can miss it. */
export interface ChangeEntry {
  id: Id;
  recordType: ChangedRecord;
  recordId: string;
  kind: 'created' | 'updated' | 'deleted';
  /** system: a background job or the payment gateway. */
  actor: { type: 'admin' | 'user' | 'system'; id: Id | null; name: string };
  /** Secrets and identity numbers show as "•••" on both sides. Empty for created and deleted. */
  changes: { field: string; before: unknown; after: unknown }[];
  createdAt: IsoDateTime;
}

export interface AdminSessionRow {
  id: Id;
  ip: string | null;
  userAgent: string | null;
  createdAt: IsoDateTime;
  lastSeenAt: IsoDateTime;
  current: boolean;
}

export interface TwoStepSetup {
  /** For typing in by hand. */
  secret: string;
  /** Draw as a QR code. */
  otpauthUrl: string;
}

/** GET /admin/roles: what each role may do, for showing on screen. */
export interface RoleInfo {
  role: AdminRole;
  areas: { area: string; read: boolean; write: boolean }[];
}
