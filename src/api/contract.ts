/**
 * InterRide API contract, v1. Types only: no runtime code, safe to copy into any client.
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
export interface PublicConfig {
  currency: 'NGN';
  fee: FeeRule;
  /** Counteroffers allowed after the passenger's opening offer, counting both sides. */
  maxCounterOffers: number;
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
  termsVersion: string;
  cities: City[];
}

/** Charged once per booking, on top of the fare. */
export type FeeRule = { type: 'fixed'; amountKobo: Kobo } | { type: 'percent'; percent: number };

export interface City {
  /** Slug, for example "abuja". */
  id: string;
  name: string;
  state: string;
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

export type FilePurpose = 'profile_photo' | 'identity' | 'licence' | 'selfie' | 'vehicle' | 'evidence';

/** POST /files, multipart: `file` (JPEG, PNG, WebP or PDF, at most 10 MB) and `purpose`. */
export interface FileRef {
  id: Id;
  purpose: FilePurpose;
  mimeType: string;
  sizeBytes: number;
  createdAt: IsoDateTime;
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

export interface Trip {
  id: Id;
  status: TripStatus;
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
  /** For people, for example "IR-7K2M9QXA". */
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
}

export interface InitializePaymentResponse {
  payment: Payment;
  /** Open in a browser or web view. The redirect afterwards proves nothing: ask GET /payments/:reference. */
  checkoutUrl: string;
}

export interface Payment {
  id: Id;
  /** Unique per attempt. */
  reference: string;
  bookingId: Id;
  gateway: 'paystack' | 'sandbox';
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
  | 'ticket_updated';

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
}

export interface Admin {
  id: Id;
  name: string;
  email: string;
  role: AdminRole;
  active: boolean;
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
}

export interface Refund {
  id: Id;
  paymentId: Id;
  amountKobo: Kobo;
  status: RefundStatus;
  reason: string;
  createdAt: IsoDateTime;
  processedAt: IsoDateTime | null;
}

export interface AdminRefundRequest {
  /** Leave out to refund everything that is left. */
  amountKobo?: Kobo;
  reason: string;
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
  type: 'payment' | 'refund' | 'payout';
  /** Money in is positive, money out is negative. */
  amountKobo: Kobo;
  bookingId: Id;
  bookingReference: string;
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
  /** Payments less refunds and payouts. */
  balanceKobo: Kobo;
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
