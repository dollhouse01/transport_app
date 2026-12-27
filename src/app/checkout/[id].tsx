import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { AppError } from '@/api/client';
import { dateTimeLabel, countdown, hoursLabel, naira } from '@/lib/format';
import { walletPart } from '@/lib/wallet';
import { openCheckout } from '@/state/checkout';
import { rulesFor } from '@/lib/places';
import { api, useConfig } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Card, Checkbox, Line, Loading, LoadFailed, Notice, Screen, Txt } from '@/ui/kit';
import { PriceLines, Problem, route, useBooking, useTimeLeft } from '@/ui/parts';

export default function Checkout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const booking = useBooking(id);
  const config = useConfig();
  const left = useTimeLeft(booking.data?.payBefore ?? null);
  const wallet = useQuery({ queryKey: ['wallet'], queryFn: api.wallet });
  const [useWallet, setUseWallet] = useState(true);
  const total = booking.data?.totalKobo ?? 0;
  // Every attempt sets the wallet's part anew, so what an earlier one set aside can be used again or freed.
  const spendable = wallet.data?.status === 'active' ? wallet.data.balanceKobo + wallet.data.creditKobo + (booking.data?.fromWalletKobo ?? 0) : 0;
  const fromWallet = useWallet ? walletPart(total, spendable) : 0;
  const pay = useAction(async () => {
    const { payment, checkoutUrl } = await api.initializePayment({ bookingId: id, useWallet: fromWallet > 0 });
    // Never send someone to pay an amount other than the one on the button.
    if (checkoutUrl && payment.amountKobo !== total - fromWallet) throw new AppError('INVALID_STATE', 'The amount to pay has changed. Check it and try again.');
    await openCheckout(router, payment.reference, checkoutUrl);
  });

  if (booking.isPending) return <Loading />;
  if (booking.isError) return <LoadFailed error={booking.error} retry={() => void booking.refetch()} />;
  const b = booking.data;
  const c = config.data ? rulesFor(config.data, b.trip).cancellation : null;
  return (
    <Screen edges={['bottom']} footer={b.can.pay
      ? <><Problem of={pay.error} /><Button title={total > fromWallet ? `Pay ${naira(total - fromWallet)}` : 'Pay from wallet'} busy={pay.isPending} disabled={wallet.isPending} onPress={() => pay.mutate()} /></>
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
      <Card>
        <PriceLines b={b} />
        {b.can.pay && spendable > 0 ? <Checkbox checked={useWallet} onChange={setUseWallet}>{`Use my wallet (${naira(spendable)})`}</Checkbox> : null}
        {b.can.pay && fromWallet > 0 ? <><Line label="From your wallet" value={naira(fromWallet)} /><Line strong label="Left to pay by card" value={naira(total - fromWallet)} /></> : null}
      </Card>
      {c ? (
        <Card>
          <Txt kind="label">If you cancel</Txt>
          <Txt kind="small">
            {hoursLabel(c.fullRefundHoursBefore)} or more before departure: you get the whole fare back. Later than that: {c.lateRefundPercent}% of the fare.
            {c.feeRefundable ? ' The booking fee is refunded too.' : ' The booking fee is not refunded.'} If the driver cancels, you get everything back.
          </Txt>
        </Card>
      ) : null}
    </Screen>
  );
}
