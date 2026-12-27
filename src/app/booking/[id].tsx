import { useQuery } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { dateTimeLabel, naira, timeLabel } from '@/lib/format';
import type { CancelBookingRequest } from '@/api/contract';
import { api } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Card, Line, Loading, LoadFailed, Notice, Row, Screen, Sheet, strong, Txt } from '@/ui/kit';
import { BookingChip, DemoControl, DriverBlock, PriceLines, Problem, Radio, ReasonSheet, route, TripPlaces, useBooking } from '@/ui/parts';
import { LastPosition } from '@/ui/LastPosition';
import { Sos } from '@/ui/Sos';
import { colors } from '@/ui/theme';

const REASONS = ['My plans changed', 'I found another way to travel', 'The driver asked me to cancel', 'The pickup time or place no longer works', 'Another reason'];

export default function BookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const q = useBooking(id);
  const [cancelling, setCancelling] = useState(false);
  const [receipt, setReceipt] = useState(false);
  const [arrived, setArrived] = useState(false);
  const confirm = useAction(() => api.confirmArrival(id), () => setArrived(false));
  const cancel = useAction((input: CancelBookingRequest) => api.cancelBooking(id, input), () => setCancelling(false));
  const [refundTo, setRefundTo] = useState<'original' | 'wallet'>('original');
  const terms = useQuery({ queryKey: ['cancellation', id], queryFn: () => api.cancellation(id), enabled: cancelling });

  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadFailed error={q.error} retry={() => void q.refetch()} />;
  const b = q.data;
  const t = b.trip;
  if (b.myRole === 'driver') return <Redirect href={{ pathname: '/drive/[id]', params: { id: t.id } }} />;
  const to = (pathname: '/chat/[id]' | '/review/[id]' | '/problem/[id]' | '/checkout/[id]') => router.push({ pathname, params: { id } });
  // The passenger may also confirm first, when the driver forgets to complete the trip.
  const arrivalAsked = b.can.confirmArrival && b.driverCompletedAt !== null;
  // Only the part paid by card can go somewhere else. The wallet's part always returns to the wallet.
  const cardRefund = b.confirmedAt && terms.data ? Math.min(terms.data.refundKobo, b.totalKobo - b.fromWalletKobo) : 0;
  const travelling = b.status === 'checked_in' || b.status === 'in_progress';

  return (
    <Screen edges={['bottom']} onRefresh={() => void q.refetch()}>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Txt kind="title">{route(t)}</Txt><Txt kind="small">{dateTimeLabel(t.departureAt)} · {b.reference}</Txt></View>
        <BookingChip b={b} />
      </Row>

      {b.can.pay ? <><Notice tone="wait" title="Not confirmed yet">Pay to keep your seat.</Notice><Button title={`Pay ${naira(b.totalKobo - b.fromWalletKobo)}`} onPress={() => to('/checkout/[id]')} /></> : null}
      {b.status === 'cancelled' || b.status === 'refund_pending' || b.status === 'refunded' ? (
        <Notice tone="plain" title={b.cancelReason ? `Cancelled: ${b.cancelReason}` : 'Cancelled'}>
          {b.status === 'refund_pending' ? 'Your refund is being sent.' : b.status === 'refunded' ? `${naira(b.refundedKobo)} was refunded.` : 'Nothing was charged.'}
        </Notice>
      ) : null}
      {b.status === 'expired' ? <Notice tone="plain" title="The seat was released">Payment was not completed in time.</Notice> : null}
      {b.status === 'disputed' ? <Notice tone="wait" title="We are looking into this">The driver isn&apos;t paid until our team has decided.</Notice> : null}

      {b.status === 'confirmed' && b.boardingCode ? (
        <Card style={{ alignItems: 'center', backgroundColor: colors.greenSoft }}>
          <Txt kind="label">Boarding code</Txt>
          <Txt style={{ fontSize: 40, lineHeight: 48, fontWeight: '800', letterSpacing: 10, color: colors.green }}>{b.boardingCode}</Txt>
          <Txt kind="small" style={{ textAlign: 'center' }}>First check that the plate number and the driver match. Then read this code to the driver.</Txt>
        </Card>
      ) : null}
      {b.status === 'checked_in' ? <Notice title="You're on board">The driver will start the journey soon.</Notice> : null}
      {b.status === 'in_progress' && !b.driverCompletedAt ? <LastPosition trip={t} /> : null}
      {arrivalAsked ? (
        <Card>
          <Txt kind="heading">Did you arrive safely?</Txt>
          <Txt kind="small">{t.driver.displayName} marked the journey complete at {timeLabel(b.driverCompletedAt!)}.</Txt>
          <Problem of={confirm.error} />
          <Button title="Yes, I have arrived" busy={confirm.isPending} onPress={() => confirm.mutate()} />
          <Button title="No, report a problem" kind="plain" onPress={() => to('/problem/[id]')} />
        </Card>
      ) : null}
      {b.can.review ? <Button title="Rate this journey" kind="offer" icon="star-outline" onPress={() => to('/review/[id]')} /> : null}
      {travelling ? <Sos tripId={t.id} /> : null}

      <Card style={{ gap: 14 }}>
        <DriverBlock driver={t.driver} trip={t} />
        {b.plateNumber ? <View><Txt kind="label">Plate number</Txt><Txt style={[strong, { fontSize: 20 }]}>{b.plateNumber}</Txt></View> : null}
        <TripPlaces trip={t} />
        {t.pickup.lat !== undefined && t.pickup.lng !== undefined ? (
          <Button title="Open pickup in Maps" kind="plain" icon="navigate-outline" onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${t.pickup.lat},${t.pickup.lng}`)} />
        ) : null}
      </Card>
      <Card><PriceLines b={b} />{b.fromWalletKobo ? <Line label="From your wallet" value={naira(b.fromWalletKobo)} /> : null}{b.refundedKobo ? <Line label="Refunded" value={naira(b.refundedKobo)} /> : null}</Card>

      {b.can.message ? <Button title={`Message ${t.driver.displayName}`} kind="plain" icon="chatbubble-outline" onPress={() => to('/chat/[id]')} /> : null}
      {b.confirmedAt ? <Button title="Receipt" kind="plain" icon="receipt-outline" onPress={() => setReceipt(true)} /> : null}
      {b.can.confirmArrival && !arrivalAsked ? <Button title="I have already arrived" kind="plain" icon="flag-outline" onPress={() => { confirm.reset(); setArrived(true); }} /> : null}
      {!arrivalAsked && b.confirmedAt ? <Button title="Report a problem" kind="plain" icon="alert-circle-outline" onPress={() => to('/problem/[id]')} /> : null}
      {b.can.cancel ? <Button title="Cancel booking" kind="link" onPress={() => { cancel.reset(); setCancelling(true); }} /> : null}

      <DemoSteps status={b.status} arrived={!!b.driverCompletedAt} id={id} />

      {cancelling ? (
        <ReasonSheet open onClose={() => setCancelling(false)} title="Cancel this booking?" reasons={REASONS} confirm="Cancel booking" busy={cancel.isPending || terms.isPending} error={terms.error ?? cancel.error}
          body={terms.data ? `${terms.data.explanation}${b.confirmedAt ? ` You get back ${naira(terms.data.refundKobo)}.` : ''}` : 'Working out your refund…'} onConfirm={(reason) => cancel.mutate(cardRefund > 0 ? { reason, refundTo } : { reason })}>
          {cardRefund > 0 ? (
            <>
              <Txt kind="label">Where should the refund go?</Txt>
              <Radio on={refundTo === 'original'} label="Back to my card or bank" onPress={() => setRefundTo('original')} />
              <Radio on={refundTo === 'wallet'} label="To my InterRide wallet, at once" onPress={() => setRefundTo('wallet')} />
              {refundTo === 'wallet' ? <Txt kind="small">You can spend it on trips. It can&apos;t be withdrawn.</Txt> : null}
              <Txt kind="label">Why are you cancelling?</Txt>
            </>
          ) : null}
        </ReasonSheet>
      ) : null}
      <Sheet open={arrived} onClose={() => setArrived(false)} title="Have you arrived?">
        <Txt>Confirm only once you are at {t.dropoff.name}. After this, the driver can be paid.</Txt>
        <Problem of={confirm.error} />
        <Button title="Yes, I am there" busy={confirm.isPending} onPress={() => confirm.mutate()} />
      </Sheet>
      {receipt ? <ReceiptSheet id={id} onClose={() => setReceipt(false)} /> : null}
    </Screen>
  );
}

function ReceiptSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['receipt', id], queryFn: () => api.receipt(id) });
  const r = q.data;
  return (
    <Sheet open onClose={onClose} title="Receipt">
      {r ? (
        <View style={{ gap: 8 }}>
          <Line label="Booking" value={r.bookingReference} /><Line label="Payment" value={r.paymentReference} /><Line label="Passenger" value={r.passengerName} />
          <Line label="Trip" value={r.route} /><Line label="Departure" value={dateTimeLabel(r.departureAt)} /><Line label="Paid" value={dateTimeLabel(r.paidAt)} />
          <PriceLines b={r} />
          {r.refundedKobo ? <Line label="Refunded" value={naira(r.refundedKobo)} /> : null}
        </View>
      ) : q.isError ? <Problem of={q.error} /> : <Loading />}
    </Sheet>
  );
}

function DemoSteps({ status, arrived, id }: { status: string; arrived: boolean; id: string }) {
  const step = status === 'confirmed' ? ['Driver checks me in', 'play the driver at the pickup point.'] : status === 'checked_in' ? ['Driver starts the journey', 'play the driver.']
    : status === 'in_progress' && !arrived ? ['Driver completes the journey', 'play the driver at the destination.'] : null;
  return step ? <DemoControl title={step[0]} hint={step[1]} run={(d) => d.demoAdvanceJourney(id)} /> : null;
}
