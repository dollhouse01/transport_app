import type { BookingStatus, Negotiation, SettlementStatus, TripStatus, VerificationStatus } from '@/api/contract';

type Tone = 'good' | 'wait' | 'bad' | 'plain';
type Look = { label: string; tone: Tone };

export const bookingLook: Record<BookingStatus, Look> = {
  awaiting_payment: { label: 'Awaiting payment', tone: 'wait' },
  payment_processing: { label: 'Checking payment', tone: 'wait' },
  confirmed: { label: 'Confirmed', tone: 'good' },
  checked_in: { label: 'Boarded', tone: 'good' },
  in_progress: { label: 'On the way', tone: 'good' },
  completed: { label: 'Completed', tone: 'plain' },
  cancelled: { label: 'Cancelled', tone: 'plain' },
  expired: { label: 'Not paid in time', tone: 'plain' },
  refund_pending: { label: 'Refund on its way', tone: 'wait' },
  refunded: { label: 'Refunded', tone: 'plain' },
  disputed: { label: 'Under review', tone: 'wait' },
  no_show: { label: 'No-show', tone: 'bad' },
};

export const tripLook: Record<TripStatus, Look> = {
  draft: { label: 'Draft', tone: 'plain' },
  published: { label: 'Published', tone: 'good' },
  full: { label: 'Full', tone: 'good' },
  in_progress: { label: 'On the way', tone: 'good' },
  completed: { label: 'Completed', tone: 'plain' },
  cancelled: { label: 'Cancelled', tone: 'plain' },
};

export const verificationLook: Record<VerificationStatus, Look> = {
  not_submitted: { label: 'Not started', tone: 'plain' },
  pending: { label: 'Under review', tone: 'wait' },
  needs_update: { label: 'Needs an update', tone: 'wait' },
  approved: { label: 'Approved', tone: 'good' },
  rejected: { label: 'Not approved', tone: 'bad' },
  expired: { label: 'Expired', tone: 'bad' },
  suspended: { label: 'Suspended', tone: 'bad' },
};

export const settlementLook: Record<SettlementStatus, Look> = {
  pending: { label: 'After the journey', tone: 'plain' },
  on_hold: { label: 'On hold', tone: 'wait' },
  ready: { label: 'Ready to pay out', tone: 'good' },
  processing: { label: 'Being sent', tone: 'wait' },
  paid: { label: 'Paid', tone: 'good' },
  failed: { label: 'Payout failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'plain' },
};

export function negotiationLook(n: Pick<Negotiation, 'status' | 'turn' | 'myRole'>): Look {
  switch (n.status) {
    case 'accepted': return { label: 'Accepted', tone: 'good' };
    case 'declined': return { label: 'Declined', tone: 'plain' };
    case 'expired': return { label: 'Expired', tone: 'plain' };
    case 'exhausted': return { label: 'No agreement', tone: 'plain' };
    default: return n.turn === n.myRole ? { label: 'Your answer needed', tone: 'wait' } : { label: 'Waiting for a reply', tone: 'plain' };
  }
}

/** Bookings the person still has something to do or expect on. */
export const isActive = (s: BookingStatus) => ['awaiting_payment', 'payment_processing', 'confirmed', 'checked_in', 'in_progress', 'disputed', 'refund_pending'].includes(s);
