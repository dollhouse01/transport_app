import type * as C from './contract';

export interface PickedFile { uri: string; name: string; mimeType: string }

/** A failed call. `code` is the contract's ErrorCode, or NETWORK when no answer came back. */
export class AppError extends Error {
  constructor(
    readonly code: C.ErrorCode | 'NETWORK',
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export interface InterRideApi {
  config(): Promise<C.PublicConfig>;

  register(input: C.RegisterRequest): Promise<C.OtpSentResponse>;
  resendOtp(phone: string): Promise<C.OtpSentResponse>;
  verifyOtp(input: C.VerifyOtpRequest): Promise<C.Session>;
  login(input: C.LoginRequest): Promise<C.Session>;
  forgotPassword(phone: string): Promise<C.OtpSentResponse>;
  resetPassword(input: C.ResetPasswordRequest): Promise<C.Session>;
  logout(): Promise<void>;

  me(): Promise<C.Me>;
  updateMe(patch: C.UpdateMeRequest): Promise<C.Me>;
  upload(file: PickedFile, purpose: C.FilePurpose): Promise<C.FileRef>;
  /** What an <Image> needs to show a stored file. */
  fileSource(id: C.Id): { uri: string; headers?: Record<string, string> };
  registerDevice(input: C.RegisterDeviceRequest): Promise<void>;
  unregisterDevice(token: string): Promise<void>;
  notifications(): Promise<C.NotificationList>;
  markNotificationsRead(): Promise<void>;
  createTicket(input: C.CreateTicketRequest): Promise<C.Ticket>;
  tickets(): Promise<C.Page<C.Ticket>>;

  /** Only after the person agreed to the face check. */
  startLiveness(): Promise<C.LivenessCheck>;
  /** One photo for each step, in order. Sending them again returns the first result. */
  sendLiveness(id: C.Id, photos: PickedFile[]): Promise<C.LivenessCheck>;
  liveness(id: C.Id): Promise<C.LivenessCheck>;

  kyc(): Promise<C.CustomerKyc>;
  submitKyc(input: C.SubmitKycRequest): Promise<C.CustomerKyc>;
  wallet(): Promise<C.MyWallet>;
  redeem(code: string): Promise<C.MyWallet>;
  startTopUp(amountKobo: C.Kobo): Promise<C.TopUpResponse>;
  topUp(reference: string): Promise<C.TopUp>;

  driverVerification(): Promise<C.DriverVerification>;
  submitDriverVerification(input: C.SubmitDriverVerificationRequest): Promise<C.DriverVerification>;
  vehicles(): Promise<C.Vehicle[]>;
  addVehicle(input: C.VehicleRequest): Promise<C.Vehicle>;
  updateVehicle(id: C.Id, input: C.UpdateVehicleRequest): Promise<C.Vehicle>;
  banks(): Promise<C.Bank[]>;
  bankAccount(): Promise<C.BankAccount | null>;
  setBankAccount(input: C.BankAccountRequest): Promise<C.BankAccount>;
  earnings(): Promise<C.DriverEarnings>;

  searchTrips(query: C.TripSearchQuery): Promise<C.Page<C.Trip>>;
  trip(id: C.Id): Promise<C.Trip>;
  reviews(userId: C.Id): Promise<C.Page<C.Review>>;
  myTrips(): Promise<C.Page<C.Trip>>;
  createTrip(input: C.CreateTripRequest): Promise<C.Trip>;
  updateTrip(id: C.Id, patch: C.UpdateTripRequest): Promise<C.Trip>;
  cancelTrip(id: C.Id, reason: string): Promise<C.Trip>;
  tripBookings(id: C.Id): Promise<C.Booking[]>;
  startTrip(id: C.Id, location?: C.LocationInput): Promise<C.Trip>;
  completeTrip(id: C.Id): Promise<C.Trip>;
  sendLocation(tripId: C.Id, at: C.LocationInput): Promise<void>;
  tripLocation(tripId: C.Id): Promise<C.TripLocation | null>;
  sos(tripId: C.Id, input: C.SosRequest): Promise<C.Ticket>;

  negotiations(role: C.Party): Promise<C.Page<C.Negotiation>>;
  negotiation(id: C.Id): Promise<C.Negotiation>;
  startNegotiation(input: C.CreateNegotiationRequest): Promise<C.Negotiation>;
  counter(id: C.Id, input: C.OfferRequest): Promise<C.Negotiation>;
  accept(id: C.Id): Promise<C.AcceptNegotiationResponse>;
  decline(id: C.Id): Promise<C.Negotiation>;

  bookings(): Promise<C.Page<C.Booking>>;
  book(input: C.CreateBookingRequest): Promise<C.Booking>;
  booking(id: C.Id): Promise<C.Booking>;
  cancellation(id: C.Id): Promise<C.CancellationPreview>;
  cancelBooking(id: C.Id, input: C.CancelBookingRequest): Promise<C.Booking>;
  checkIn(id: C.Id, code: string): Promise<C.Booking>;
  markNoShow(id: C.Id): Promise<C.Booking>;
  confirmArrival(id: C.Id): Promise<C.Booking>;
  dispute(id: C.Id, input: C.DisputeRequest): Promise<C.Booking>;
  receipt(id: C.Id): Promise<C.Receipt>;
  /** Newest first. */
  messages(id: C.Id): Promise<C.Page<C.Message>>;
  sendMessage(id: C.Id, body: string): Promise<C.Message>;
  review(id: C.Id, input: C.ReviewRequest): Promise<C.Review>;

  initializePayment(input: C.InitializePaymentRequest): Promise<C.InitializePaymentResponse>;
  payment(reference: string): Promise<C.Payment>;
}
