import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { dateTimeLabel, countdown, naira } from '@/lib/format';
import { api, demo, useConfig } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Card, Loading, LoadFailed, Notice, Screen, Txt } from '@/ui/kit';
import { PriceLines, Problem, route, useBooking, useTimeLeft } from '@/ui/parts';

const PAYMENT_RETURN = 'interride://payment';

export default function Checkout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const booking = useBooking(id);
  const config = useConfig();
  const left = useTimeLeft(booking.data?.payBefore ?? null);
  const pay = useAction(async () => {
    const { payment, checkoutUrl } = await api.initializePayment({ bookingId: id });
    const params = { reference: payment.reference };
    if (demo) { router.push({ pathname: '/demo-checkout', params }); return; }
    // However the browser closes, the next screen asks the server what happened.
    await WebBrowser.openAuthSessionAsync(checkoutUrl, PAYMENT_RETURN);
    router.navigate({ pathname: '/payment', params });
  });

  if (booking.isPending) return <Loading />;
  if (booking.isError) return <LoadFailed error={booking.error} retry={() => void booking.refetch()} />;
  const b = booking.data;
  const c = config.data?.cancellation;
  return (
    <Screen edges={['bottom']} footer={b.can.pay
      ? <><Problem of={pay.error} /><Button title={`Pay ${naira(b.totalKobo)}`} busy={pay.isPending} onPress={() => pay.mutate()} /></>
      : <Button title="Open booking" onPress={() => router.replace({ pathname: '/booking/[id]', params: { id } })} />}>
      <Txt kind="title">{route(b.trip)}</Txt>
      {b.can.pay && b.payBefore ? (
        <Notice title={`${naira(b.farePerSeatKobo)} per seat agreed`}>Your {b.seats === 1 ? 'seat is' : 'seats are'} held for {countdown(left)}. Pay before then to keep {b.seats === 1 ? 'it' : 'them'}.</Notice>
      ) : null}
      {!b.can.pay ? <Notice tone="plain" title={b.status === 'expired' ? 'The seat hold has ended' : 'Nothing to pay here'}>{b.status === 'expired' ? 'Payment was not completed in time. You can book this trip again if seats are left.' : 'This booking is no longer waiting for payment.'}</Notice> : null}
      <Card>
        <Txt>{dateTimeLabel(b.trip.departureAt)}</Txt>
        <Txt kind="small">From {b.trip.pickup.name}, {b.trip.origin.name}</Txt>
        <Txt kind="small">With {b.trip.driver.displayName}, {b.trip.vehicle.make} {b.trip.vehicle.model}</Txt>
      </Card>
      <Card><PriceLines b={b} /></Card>
      {c ? (
        <Card>
          <Txt kind="label">If you cancel</Txt>
          <Txt kind="small">
            {c.fullRefundHoursBefore} hours or more before departure: you get the whole fare back. Later than that: {c.lateRefundPercent}% of the fare.
            {c.feeRefundable ? ' The booking fee is refunded too.' : ' The booking fee is not refunded.'} If the driver cancels, you get everything back.
          </Txt>
        </Card>
      ) : null}
    </Screen>
  );
}
