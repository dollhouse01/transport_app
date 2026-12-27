import type { Href } from 'expo-router';
import type { Notification, Party } from '@/api/contract';

/** The screen a notification is about. A trip with no booking is one the person drives. */
export function linkFor({ type, data }: Pick<Notification, 'type' | 'data'>): { href: Href; role?: Party } | null {
  if (type === 'driver_status_changed' || type === 'vehicle_status_changed') return { href: '/post', role: 'driver' };
  if (type === 'payout_paid') return { href: '/driver/earnings' };
  if (type === 'kyc_status_changed') return { href: '/identity' };
  if (type === 'wallet_changed') return { href: '/wallet' };
  if (type === 'announcement') return null;
  if (type === 'ticket_updated') return { href: '/support' };
  if (type === 'message_received' && data.bookingId) return { href: { pathname: '/chat/[id]', params: { id: data.bookingId } } };
  if (data.negotiationId && !data.bookingId) return { href: { pathname: '/offer/[id]', params: { id: data.negotiationId } } };
  if (data.bookingId) return { href: { pathname: '/booking/[id]', params: { id: data.bookingId } } };
  if (data.tripId) return { href: { pathname: '/drive/[id]', params: { id: data.tripId } } };
  return null;
}
