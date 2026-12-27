import type { QueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import type { RealtimeEvents } from '@/api/contract';
import type { HttpApi } from '@/api/http';

/** Events only say that something changed; the screens then fetch the record again. */
export function connectRealtime(origin: string, api: HttpApi, cache: QueryClient) {
  const socket: Socket<RealtimeEventsMap> = io(`${origin}/realtime`, {
    transports: ['websocket'],
    auth: (send) => { api.freshToken().then((token) => send({ token }), () => send({ token: api.accessToken() })); },
  });
  const refresh = (...keys: string[]) => keys.forEach((k) => void cache.invalidateQueries({ queryKey: [k] }));
  socket.on('negotiation.updated', () => refresh('negotiations', 'negotiation', 'bookings', 'my-trips'));
  socket.on('booking.updated', () => refresh('bookings', 'booking', 'trip-bookings', 'my-trips', 'payment'));
  socket.on('trip.updated', () => refresh('trip', 'my-trips', 'booking', 'bookings', 'search'));
  socket.on('trip.location', (at) => cache.setQueryData(['location', at.tripId], at));
  socket.on('message.created', (m) => refresh(`messages-${m.bookingId}`));
  socket.on('notification.created', () => refresh('notifications', 'me', 'driver', 'vehicles', 'kyc', 'wallet'));
  // Events missed while disconnected are not sent again.
  let connectedBefore = false;
  socket.on('connect', () => { if (connectedBefore) void cache.invalidateQueries(); connectedBefore = true; });
  return () => { socket.disconnect(); };
}
type RealtimeEventsMap = { [K in keyof RealtimeEvents]: (payload: RealtimeEvents[K]) => void };
