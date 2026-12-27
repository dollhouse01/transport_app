import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppError } from '@/api/client';
import { naira } from '@/lib/format';
import { api, queryClient } from '@/state/session';
import { Button, Empty, Loading, LoadFailed, Screen } from '@/ui/kit';
import { useBooking } from '@/ui/parts';

/** The gateway returns to the same link for bookings and wallet top-ups, with only a reference. */
async function find(reference: string) {
  try {
    return { kind: 'booking' as const, ...(await api.payment(reference)) };
  } catch (e) {
    if (!(e instanceof AppError) || e.code !== 'NOT_FOUND') throw e;
    return { kind: 'top-up' as const, ...(await api.topUp(reference)) };
  }
}

/** Opened when the gateway's page closes, also by the link it returns to. The server alone says whether money arrived. */
export default function PaymentResult() {
  const { reference } = useLocalSearchParams<{ reference: string }>();
  const payment = useQuery({
    queryKey: ['payment', reference], queryFn: () => find(reference), enabled: !!reference,
    refetchInterval: (q) => (!q.state.data || q.state.data.status === 'pending' ? 3000 : false),
  });
  const status = payment.data?.status;
  useEffect(() => { if (status && status !== 'pending') for (const key of ['booking', 'wallet']) void queryClient.invalidateQueries({ queryKey: [key] }); }, [status]);

  if (!reference) return <Empty icon="card-outline" title="No payment to show" />;
  if (payment.isPending) return <Loading />;
  if (payment.isError) return <LoadFailed error={payment.error} retry={() => void payment.refetch()} />;
  if (payment.data.kind === 'top-up') return <TopUpResult status={payment.data.status} amountKobo={payment.data.amountKobo} />;
  return <Result bookingId={payment.data.bookingId} status={payment.data.status} reason={payment.data.failureReason} />;
}

function TopUpResult({ status, amountKobo }: { status: string; amountKobo: number }) {
  const router = useRouter();
  const done = <Button title="Open wallet" onPress={() => router.dismissTo('/wallet')} />;
  return (
    <Screen edges={['bottom']}>
      {status === 'pending' ? <><Loading /><Empty icon="time-outline" title="Checking your payment" body="If you paid, it is safe to leave. The money shows in your wallet as soon as the bank answers." action={done} /></>
        : status === 'successful' ? <Empty icon="checkmark-circle" title={`${naira(amountKobo)} added to your wallet`} action={done} />
          : <Empty icon="close-circle-outline" title="The payment didn't go through" body="Nothing was added to your wallet." action={done} />}
    </Screen>
  );
}

function Result({ bookingId, status, reason }: { bookingId: string; status: string; reason: string | null }) {
  const router = useRouter();
  const booking = useBooking(bookingId);
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 20000); return () => clearTimeout(t); }, []);
  const open = () => { router.dismissAll(); router.navigate('/bookings'); router.push({ pathname: '/booking/[id]', params: { id: bookingId } }); };
  const b = booking.data;

  if (status === 'pending' || (status === 'successful' && (!b || ['awaiting_payment', 'payment_processing'].includes(b.status)))) {
    return (
      <Screen edges={['bottom']}>
        <Loading />
        <Empty icon="time-outline" title="Checking your payment" body={slow ? 'This is taking longer than usual. If you paid, it is safe to leave: we will confirm your booking as soon as the bank answers.' : 'Please wait a moment.'}
          action={slow ? <><Button title="Open booking" kind="plain" onPress={open} />
            {b?.can.pay ? <Button title="I didn't pay. Go back" kind="link" onPress={() => router.dismissTo({ pathname: '/checkout/[id]', params: { id: bookingId } })} /> : null}</> : null} />
      </Screen>
    );
  }
  if (status === 'failed') {
    return (
      <Screen edges={['bottom']}>
        <Empty icon="close-circle-outline" title="The payment didn't go through" body={`${reason ? `${reason.replace(/\.$/, '')}.` : 'No booking was made.'} ${b?.can.pay ? 'Your seat is still held, so you can try again.' : 'The seat hold has ended.'}`}
          action={<Button title={b?.can.pay ? 'Try again' : 'Open booking'} onPress={b?.can.pay ? () => router.dismissTo({ pathname: '/checkout/[id]', params: { id: bookingId } }) : open} />} />
      </Screen>
    );
  }
  const confirmed = status === 'successful' && !!b && !['cancelled', 'expired', 'refund_pending', 'refunded'].includes(b.status);
  return (
    <Screen edges={['bottom']}>
      {confirmed ? <Empty icon="checkmark-circle" title="Your seat is confirmed" body={`Booking ${b.reference}. The driver has been told.`} action={<Button title="Open booking" onPress={open} />} />
        : <Empty icon="return-down-back-outline" title="Your payment is being returned" body="The seats were no longer free when the payment arrived, so you get everything back." action={<Button title="Open booking" onPress={open} />} />}
    </Screen>
  );
}
