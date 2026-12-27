import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { Negotiation } from '@/api/contract';
import { countdown, dateTimeLabel, naira, parseNaira, seatsLabel, timeLabel } from '@/lib/format';
import { negotiationLook } from '@/lib/status';
import { api, useConfig } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Card, Chip, Field, Loading, LoadFailed, Notice, Row, Screen, Txt } from '@/ui/kit';
import { live, Problem, route, useTimeLeft } from '@/ui/parts';
import { colors } from '@/ui/theme';

export default function OfferScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['negotiation', id], queryFn: () => api.negotiation(id), ...live(8000) });
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadFailed error={q.error} retry={() => void q.refetch()} />;
  // A new offer starts the answer form afresh.
  return <Talk key={q.data.offers.length} n={q.data} refetch={() => void q.refetch()} />;
}

function Talk({ n, refetch }: { n: Negotiation; refetch: () => void }) {
  const router = useRouter();
  const config = useConfig();
  const left = useTimeLeft(n.expiresAt);
  const range = n.can.counter;
  const [countering, setCountering] = useState(false);
  const [price, setPrice] = useState(() => (range ? String(suggest(range) / 100) : ''));
  const [wrong, setWrong] = useState<string | null>(null);
  const driver = n.myRole === 'driver';
  const other = driver ? n.passenger.displayName : n.trip.driver.displayName;
  const amount = naira(n.currentAmountPerSeatKobo);

  const accept = useAction(() => api.accept(n.id), ({ booking }) => { if (!driver) router.replace({ pathname: '/checkout/[id]', params: { id: booking.id } }); });
  const decline = useAction(() => api.decline(n.id));
  const counter = useAction((amountPerSeatKobo: number) => api.counter(n.id, { amountPerSeatKobo }));
  const busy = accept.isPending || decline.isPending || counter.isPending;
  const send = () => {
    const kobo = parseNaira(price);
    if (!range || kobo === null || kobo < range.minKobo || kobo > range.maxKobo) setWrong(range && `Enter a whole amount from ${naira(range.minKobo)} to ${naira(range.maxKobo)}.`);
    else { setWrong(null); counter.mutate(kobo); }
  };

  return (
    <Screen edges={['bottom']} onRefresh={refetch}>
      <View>
        <Row><Txt kind="title" style={{ flex: 1 }}>{other}</Txt><Chip {...negotiationLook(n)} /></Row>
        <Txt kind="small">{route(n.trip)}, {dateTimeLabel(n.trip.departureAt)}</Txt>
        <Txt kind="small">{seatsLabel(n.seats)} · listed {naira(n.trip.farePerSeatKobo)} per seat</Txt>
      </View>

      <Card style={{ gap: 12 }}>
        {n.offers.map((o) => {
          const mine = o.by === n.myRole;
          return (
            <View key={o.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', padding: 12, borderRadius: 14, backgroundColor: mine ? colors.greenSoft : colors.field }}>
              <Txt kind="small">{mine ? 'You' : other} · {o.round === 0 ? 'offer' : `counter ${o.round} of ${config.data?.maxCounterOffers ?? 3}`} · {timeLabel(o.createdAt)}</Txt>
              <Txt kind="price">{naira(o.amountPerSeatKobo)}<Txt kind="small">/seat</Txt></Txt>
            </View>
          );
        })}
      </Card>

      {n.turn ? (
        <>
          {n.turn === n.myRole ? (
            <>
              {n.countersLeft === 0 ? <Notice tone="wait" title="This is the final offer">Accept it or decline. No more counteroffers are left.</Notice> : null}
              <Problem of={accept.error ?? decline.error ?? counter.error} />
              {countering && range ? (
                <Card>
                  <Field label="Your counter price per seat (₦)" value={price} onChangeText={setPrice} keyboardType="number-pad" error={wrong} hint={`From ${naira(range.minKobo)} to ${naira(range.maxKobo)}`} autoFocus />
                  <Row>
                    <Button style={{ flex: 1 }} title="Send" busy={counter.isPending} disabled={busy} onPress={send} />
                    <Button style={{ flex: 1 }} title="Cancel" kind="plain" onPress={() => setCountering(false)} />
                  </Row>
                </Card>
              ) : (
                <>
                  <Button title={`Accept ${amount} per seat`} busy={accept.isPending} disabled={busy || !n.can.accept} onPress={() => accept.mutate()} />
                  {range ? <Button title="Make a counteroffer" kind="offer" disabled={busy} onPress={() => setCountering(true)} /> : null}
                  <Button title="Decline" kind="plain" busy={decline.isPending} disabled={busy || !n.can.decline} onPress={() => decline.mutate()} />
                </>
              )}
            </>
          ) : <Notice tone="plain" title={`Waiting for ${other}`}>We&apos;ll tell you when they answer. No seat is held yet.</Notice>}
          <Txt kind="small">{n.expiresAt ? `This offer ends in ${countdown(left)}. ` : ''}{n.countersLeft} {n.countersLeft === 1 ? 'counteroffer' : 'counteroffers'} left between you.</Txt>
        </>
      ) : n.status === 'accepted' ? (
        <>
          <Notice title={`${amount} per seat agreed`}>{driver ? 'The passenger is paying now. The booking shows on your trip once the payment is verified.' : 'Your seat is held while you pay.'}</Notice>
          {driver ? <Button title="Open your trip" onPress={() => router.push({ pathname: '/drive/[id]', params: { id: n.trip.id } })} />
            : n.bookingId ? <Button title="Open booking" onPress={() => router.push({ pathname: '/booking/[id]', params: { id: n.bookingId! } })} /> : null}
        </>
      ) : (
        <>
          <Notice tone="plain" title={n.status === 'expired' ? 'This offer ran out of time' : 'No agreement on the fare'}>{driver ? 'Your seats are still open to other passengers.' : 'You can look at the trip again or choose another one.'}</Notice>
          {!driver ? <Button title="Back to the trip" kind="plain" onPress={() => router.dismissTo({ pathname: '/trip/[id]', params: { id: n.trip.id, seats: n.seats } })} /> : null}
        </>
      )}
    </Screen>
  );
}

const suggest = ({ minKobo, maxKobo }: { minKobo: number; maxKobo: number }) => {
  const mid = Math.round((minKobo + maxKobo) / 20000) * 10000;
  return mid >= minKobo && mid <= maxKobo ? mid : minKobo;
};
