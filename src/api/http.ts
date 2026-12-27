import { Platform } from 'react-native';
import { AppError, type InterRideApi, type PickedFile } from './client';
import type * as C from './contract';

export type SavedSession = Pick<C.Session, 'refreshToken' | 'accessToken' | 'accessTokenExpiresAt'>;
export interface TokenStore {
  get(): Promise<SavedSession | null>;
  set(session: SavedSession | null): Promise<void>;
}

const TIMEOUT_MS = 20000;
const UPLOAD_TIMEOUT_MS = 90000;
/** Still good for at least another minute. */
const isFresh = (s: SavedSession) => Date.parse(s.accessTokenExpiresAt) - Date.now() > 60000;
const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

async function attach(form: FormData, field: string, file: PickedFile) {
  if (Platform.OS === 'web') form.append(field, await (await fetch(file.uri)).blob(), file.name);
  // React Native reads the file from its address when given this shape.
  else form.append(field, { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
}

/** The live API. Method for method it follows contract/API.md in dollhouse01/transport. */
export class HttpApi implements InterRideApi {
  private access: string | null = null;
  private refreshing: Promise<boolean> | null = null;
  /** Keys of requests whose answer was lost, so that sending the same thing again can't do it twice. */
  private unanswered = new Map<string, string>();

  constructor(
    /** Ends in /v1. */
    private base: string,
    private tokens: TokenStore,
    private onSignedOut: () => void,
  ) {}

  /**
   * Signs in with what was saved, if anything. False means the person must sign in.
   * Refreshes only when it must: an app closed before the answer arrives loses its only refresh token.
   */
  async restore(): Promise<boolean> {
    const saved = await this.tokens.get();
    if (!saved) return false;
    if (!isFresh(saved)) return this.refresh();
    this.access = saved.accessToken;
    return true;
  }
  accessToken = () => this.access;
  /** A token that has not run out, for the realtime connection. */
  freshToken = async () => { await this.restore(); return this.access; };

  private async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), isForm ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS);
    try {
      return await fetch(this.base + path, {
        method,
        signal: abort.signal,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
          ...(this.access ? { Authorization: `Bearer ${this.access}` } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      });
    } catch {
      throw new AppError('NETWORK', "Can't reach Ride2Geda. Check your connection and try again.");
    } finally {
      clearTimeout(timer);
    }
  }

  private async call<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
    let res = await this.send(method, path, body, headers);
    if (res.status === 401 && !path.startsWith('/auth/') && (await this.refresh())) {
      res = await this.send(method, path, body, headers);
    }
    return this.read<T>(res);
  }

  private async read<T>(res: Response): Promise<T> {
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    let json: unknown = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* a proxy's HTML page, handled below */ }
    if (res.ok) return json as T;
    const error = (json as C.ApiError | null)?.error;
    throw new AppError(error?.code ?? 'INTERNAL', error?.message ?? 'Something went wrong on our side. Try again shortly.', error?.fields);
  }

  /** For calls the server can recognise when repeated. */
  private async once<T>(path: string, body?: unknown): Promise<T> {
    const what = `${path} ${JSON.stringify(body ?? null)}`;
    const key = this.unanswered.get(what) ?? newKey();
    this.unanswered.set(what, key);
    try {
      const out = await this.call<T>('POST', path, body, { 'Idempotency-Key': key });
      this.unanswered.delete(what);
      return out;
    } catch (e) {
      if (e instanceof AppError && e.code !== 'NETWORK' && e.code !== 'INTERNAL') this.unanswered.delete(what);
      throw e;
    }
  }

  /** A refresh token works once, so everyone who needs one shares the same call. */
  private refresh(): Promise<boolean> {
    this.refreshing ??= this.doRefresh().finally(() => { this.refreshing = null; });
    return this.refreshing;
  }
  private async doRefresh(): Promise<boolean> {
    const saved = await this.tokens.get();
    if (!saved) return false;
    const res = await this.send('POST', '/auth/refresh', { refreshToken: saved.refreshToken });
    if (res.status === 401 || res.status === 403) {
      this.access = null;
      await this.tokens.set(null);
      this.onSignedOut();
      return false;
    }
    await this.keep(await this.read<C.Session>(res));
    return true;
  }
  private async keep(s: C.Session) {
    // Saved before it is used: from first use on, the server refuses the old one.
    await this.tokens.set({ refreshToken: s.refreshToken, accessToken: s.accessToken, accessTokenExpiresAt: s.accessTokenExpiresAt });
    this.access = s.accessToken;
    return s;
  }

  private get = <T>(path: string, query?: object) => {
    const parts = Object.entries(query ?? {}).filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    return this.call<T>('GET', parts.length ? `${path}?${parts.join('&')}` : path);
  };
  private post = <T>(path: string, body?: unknown) => this.call<T>('POST', path, body);

  config = () => this.get<C.PublicConfig>('/config');

  register = (b: C.RegisterRequest) => this.post<C.OtpSentResponse>('/auth/register', b);
  resendOtp = (phone: string) => this.post<C.OtpSentResponse>('/auth/resend-otp', { phone });
  verifyOtp = async (b: C.VerifyOtpRequest) => this.keep(await this.post<C.Session>('/auth/verify-otp', b));
  login = async (b: C.LoginRequest) => this.keep(await this.post<C.Session>('/auth/login', b));
  forgotPassword = (phone: string) => this.post<C.OtpSentResponse>('/auth/forgot-password', { phone });
  resetPassword = async (b: C.ResetPasswordRequest) => this.keep(await this.post<C.Session>('/auth/reset-password', b));
  logout = async () => {
    const saved = await this.tokens.get();
    try {
      if (saved) await this.post<void>('/auth/logout', { refreshToken: saved.refreshToken });
    } catch { /* signing out on the phone must work without a connection */ }
    this.access = null;
    await this.tokens.set(null);
  };

  me = () => this.get<C.Me>('/me');
  updateMe = (b: C.UpdateMeRequest) => this.call<C.Me>('PATCH', '/me', b);
  upload = async (file: PickedFile, purpose: C.FilePurpose) => {
    const form = new FormData();
    form.append('purpose', purpose);
    await attach(form, 'file', file);
    return this.call<C.FileRef>('POST', '/files', form);
  };
  fileSource = (id: C.Id) => ({ uri: `${this.base}/files/${id}`, headers: { Authorization: `Bearer ${this.access}` } });
  registerDevice = (b: C.RegisterDeviceRequest) => this.post<void>('/devices', b);
  unregisterDevice = (token: string) => this.call<void>('DELETE', `/devices/${encodeURIComponent(token)}`);
  notifications = () => this.get<C.NotificationList>('/notifications', { pageSize: 50 });
  markNotificationsRead = () => this.post<void>('/notifications/read', {});
  createTicket = (b: C.CreateTicketRequest) => this.post<C.Ticket>('/support/tickets', b);
  tickets = () => this.get<C.Page<C.Ticket>>('/support/tickets', { pageSize: 50 });

  startLiveness = () => this.post<C.LivenessCheck>('/liveness-checks', { faceCheckConsent: true } satisfies C.StartLivenessRequest);
  sendLiveness = async (id: C.Id, photos: PickedFile[]) => {
    const form = new FormData();
    for (const p of photos) await attach(form, 'photos', p);
    return this.call<C.LivenessCheck>('POST', `/liveness-checks/${id}/photos`, form);
  };
  liveness = (id: C.Id) => this.get<C.LivenessCheck>(`/liveness-checks/${id}`);

  kyc = () => this.get<C.CustomerKyc>('/kyc');
  submitKyc = (b: C.SubmitKycRequest) => this.post<C.CustomerKyc>('/kyc', b);
  wallet = () => this.get<C.MyWallet>('/wallet', { pageSize: 50 });
  redeem = (code: string) => this.post<C.MyWallet>('/wallet/redeem', { code });
  startTopUp = (amountKobo: C.Kobo) => this.once<C.TopUpResponse>('/wallet/top-ups', { amountKobo });
  topUp = (reference: string) => this.get<C.TopUp>(`/wallet/top-ups/${encodeURIComponent(reference)}`);

  driverVerification = () => this.get<C.DriverVerification>('/drivers/verification');
  submitDriverVerification = (b: C.SubmitDriverVerificationRequest) => this.post<C.DriverVerification>('/drivers/verification', b);
  vehicles = () => this.get<C.Vehicle[]>('/vehicles');
  addVehicle = (b: C.VehicleRequest) => this.post<C.Vehicle>('/vehicles', b);
  updateVehicle = (id: C.Id, b: C.UpdateVehicleRequest) => this.call<C.Vehicle>('PATCH', `/vehicles/${id}`, b);
  banks = () => this.get<C.Bank[]>('/banks');
  bankAccount = () => this.get<C.BankAccount | null>('/drivers/bank-account');
  setBankAccount = (b: C.BankAccountRequest) => this.call<C.BankAccount>('PUT', '/drivers/bank-account', b);
  earnings = () => this.get<C.DriverEarnings>('/drivers/earnings', { pageSize: 50 });

  searchTrips = (q: C.TripSearchQuery) => this.get<C.Page<C.Trip>>('/trips/search', { pageSize: 50, ...q });
  trip = (id: C.Id) => this.get<C.Trip>(`/trips/${id}`);
  reviews = (userId: C.Id) => this.get<C.Page<C.Review>>(`/users/${userId}/reviews`);
  myTrips = () => this.get<C.Page<C.Trip>>('/trips/mine', { pageSize: 50 });
  createTrip = (b: C.CreateTripRequest) => this.post<C.Trip>('/trips', b);
  updateTrip = (id: C.Id, b: C.UpdateTripRequest) => this.call<C.Trip>('PATCH', `/trips/${id}`, b);
  cancelTrip = (id: C.Id, reason: string) => this.post<C.Trip>(`/trips/${id}/cancel`, { reason });
  tripBookings = (id: C.Id) => this.get<C.Booking[]>(`/trips/${id}/bookings`);
  startTrip = (id: C.Id, location?: C.LocationInput) => this.post<C.Trip>(`/trips/${id}/start`, { location });
  completeTrip = (id: C.Id) => this.post<C.Trip>(`/trips/${id}/complete`);
  sendLocation = (id: C.Id, at: C.LocationInput) => this.post<void>(`/trips/${id}/location`, at);
  tripLocation = (id: C.Id) => this.get<C.TripLocation | null>(`/trips/${id}/location`);
  sos = (id: C.Id, b: C.SosRequest) => this.post<C.Ticket>(`/trips/${id}/sos`, b);

  negotiations = (role: C.Party) => this.get<C.Page<C.Negotiation>>('/negotiations', { role, pageSize: 50 });
  negotiation = (id: C.Id) => this.get<C.Negotiation>(`/negotiations/${id}`);
  startNegotiation = (b: C.CreateNegotiationRequest) => this.once<C.Negotiation>('/negotiations', b);
  counter = (id: C.Id, b: C.OfferRequest) => this.once<C.Negotiation>(`/negotiations/${id}/offers`, b);
  accept = (id: C.Id) => this.once<C.AcceptNegotiationResponse>(`/negotiations/${id}/accept`);
  decline = (id: C.Id) => this.post<C.Negotiation>(`/negotiations/${id}/decline`);

  bookings = () => this.get<C.Page<C.Booking>>('/bookings', { role: 'passenger', pageSize: 50 });
  book = (b: C.CreateBookingRequest) => this.once<C.Booking>('/bookings', b);
  booking = (id: C.Id) => this.get<C.Booking>(`/bookings/${id}`);
  cancellation = (id: C.Id) => this.get<C.CancellationPreview>(`/bookings/${id}/cancellation`);
  cancelBooking = (id: C.Id, b: C.CancelBookingRequest) => this.post<C.Booking>(`/bookings/${id}/cancel`, b);
  checkIn = (id: C.Id, code: string) => this.post<C.Booking>(`/bookings/${id}/check-in`, { code });
  markNoShow = (id: C.Id) => this.post<C.Booking>(`/bookings/${id}/no-show`);
  confirmArrival = (id: C.Id) => this.post<C.Booking>(`/bookings/${id}/confirm-arrival`);
  dispute = (id: C.Id, b: C.DisputeRequest) => this.post<C.Booking>(`/bookings/${id}/dispute`, b);
  receipt = (id: C.Id) => this.get<C.Receipt>(`/bookings/${id}/receipt`);
  messages = (id: C.Id) => this.get<C.Page<C.Message>>(`/bookings/${id}/messages`, { pageSize: 50 });
  sendMessage = (id: C.Id, body: string) => this.post<C.Message>(`/bookings/${id}/messages`, { body });
  review = (id: C.Id, b: C.ReviewRequest) => this.post<C.Review>(`/bookings/${id}/review`, b);

  initializePayment = (b: C.InitializePaymentRequest) => this.once<C.InitializePaymentResponse>('/payments/initialize', b);
  payment = (reference: string) => this.get<C.Payment>(`/payments/${encodeURIComponent(reference)}`);
}
