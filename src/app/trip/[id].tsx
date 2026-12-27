import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { dateTimeLabel, naira, parseNaira, seatsLabel, timeLabel, watDate } from '@/lib/format';
import { rulesFor } from '@/lib/places';
import { api, useConfig, useMe } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Card, Field, Loading, LoadFailed, Notice, Row, Screen, Stepper, strong, Txt } from '@/ui/kit';
import { DriverBlock, Fare, live, Problem, route, TripPlaces } from '@/ui/parts';

export default function TripScreen() {
  const { id, seats: asked } = useLocalSearchParams<{ id: string; seats?: string }>();
  const router = useRouter();
  const config = useConfig();
  const me = useMe();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => api.trip(id), ...live() });
  const open = useQuery({ queryKey: ['negotiations', 'passenger'], queryFn: () => api.negotiations('passenger') });
  const reviews = useQuery({ queryKey: ['reviews', trip.data?.driver.id], queryFn: () => api.reviews(trip.data!.driver.id), enabled: !!trip.data });
  const [seats, setSeats] = useState(Number(asked) || 1);
  const [price, setPrice] = useState('');
  const [wrong, setWrong] = useState<string | null>(null);

  const book = useAction(() => api.book({ tripId: id, seats }), (b) => router.push({ pathname: '/checkout/[id]', params: { id: b.id } }));
  const offer = useAction((amountPerSeatKobo: number) => api.startNegotiation({ tripId: id, seats, amountPerSeatKobo }), (n) => router.push({ pathname: '/offer/[id]', params: { id: n.id } }));

  if (trip.isPending) return <Loading />;
  if (trip.isError) return <LoadFailed error={trip.error} retry={() => void trip.refetch()} />;
  const t = trip.data;
  const fee = config.data ? rulesFor(config.data, t).fee : null;
  const mine = open.data?.items.find((n) => n.trip.id === id && (n.turn || n.status === 'accepted'));
  const bookable = t.status === 'published' && t.seatsAvailable >= seats;
  const send = () => {
    const kobo = parseNaira(price);
    if (kobo === null || kobo < t.minOfferKobo || kobo > t.farePerSeatKobo) {
      setWrong(`Enter a whole amount from ${naira(t.minOfferKobo)} to ${naira(t.farePerSeatKobo)}.`);
      return;
    }
    setWrong(null);
    offer.mutate(kobo);
  };

  return (
    <Screen edges={['bottom']} onRefresh={() => void trip.refetch()}>
      <Txt kind="title">{route(t)}</Txt>
      <Card style={{ gap: 14 }}>
        <Row style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Txt>{dateTimeLabel(t.departureAt)}</Txt>
            <Txt kind="small">Arrives about {(watDate(t.estimatedArrivalAt) === watDate(t.departureAt) ? timeLabel : dateTimeLabel)(t.estimatedArrivalAt)}</Txt>
            <Txt kind="small">{seatsLabel(t.seatsAvailable)} left</Txt>
          </View>
          <Fare kobo={t.farePerSeatKobo} />
        </Row>
        <TripPlaces trip={t} />
        <DriverBlock driver={t.driver} trip={t} />
        {reviews.data?.items.slice(0, 3).map((r) => (
          <View key={r.id}><Txt kind="small">★ {r.rating} · {r.reviewer.displayName}</Txt>{r.comment ? <Txt style={{ fontSize: 15 }}>{r.comment}</Txt> : null}</View>
        ))}
      </Card>

      {mine?.turn ? (
        <>
          <Notice title="You have an open offer on this trip">{mine.turn === 'passenger' ? 'The driver has answered.' : 'Waiting for the driver.'}</Notice>
          <Button title="Open your offer" onPress={() => router.push({ pathname: '/offer/[id]', params: { id: mine.id } })} />
        </>
      ) : !['published', 'full'].includes(t.status) || t.seatsAvailable === 0 ? (
        <Notice tone="plain" title={t.status === 'full' || t.seatsAvailable === 0 ? 'This trip is full' : 'This trip is no longer taking bookings'}>Go back to see other trips.</Notice>
      ) : config.data?.customerKycRequired && me.data && me.data.kycStatus !== 'approved' && me.data.driverStatus !== 'approved' ? (
        <>
          <Notice tone="wait" title={me.data.kycStatus === 'pending' ? 'We are checking your identity' : 'Confirm your identity first'}>{me.data.kycStatus === 'pending' ? 'You can book as soon as it is approved.' : 'Ride2Geda checks every passenger once before their first booking.'}</Notice>
          <Button title={me.data.kycStatus === 'pending' ? 'See progress' : 'Confirm my identity'} onPress={() => router.push('/identity')} />
        </>
      ) : (
        <>
          <Row><Stepper label="Seats" value={seats} max={t.seatsAvailable} onChange={setSeats} /></Row>
          {!bookable ? <Txt kind="small">Only {seatsLabel(t.seatsAvailable)} left.</Txt> : null}
          <Problem of={book.error} />
          <Button title={seats > 1 ? `Book ${seats} seats at ${naira(t.farePerSeatKobo * seats)}` : `Book at ${naira(t.farePerSeatKobo)}`} disabled={!bookable || offer.isPending} busy={book.isPending} onPress={() => book.mutate()} />
          <Txt kind="heading">Or make an offer</Txt>
          <Txt kind="small">Offers must be at least {naira(t.minOfferKobo)} per seat. The driver can accept, counter or decline. No seat is held until you agree.</Txt>
          <Field label="Your price per seat (₦)" value={price} onChangeText={setPrice} error={wrong} keyboardType="number-pad" placeholder={`e.g. ${Math.round((t.farePerSeatKobo * 0.85) / 10000) * 100}`} />
          {seats > 1 && parseNaira(price) ? <Txt style={strong}>{naira(parseNaira(price)! * seats)} for {seats} seats</Txt> : null}
          <Problem of={offer.error} />
          <Button kind="offer" title="Send offer" disabled={!bookable || book.isPending} busy={offer.isPending} onPress={send} />
          {fee?.type === 'fixed' ? <Txt kind="small">A booking fee of {naira(fee.amountKobo)} is added once per booking.</Txt>
            : fee?.type === 'percent' ? <Txt kind="small">A booking fee of {fee.percent}% is added.</Txt> : null}
        </>
      )}
    </Screen>
  );
}
