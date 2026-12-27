import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import type { Booking } from '@/api/contract';
import { dateTimeLabel, naira, seatsLabel } from '@/lib/format';
import { isActive, negotiationLook } from '@/lib/status';
import { api } from '@/state/session';
import { Button, Card, Chip, Empty, Loading, LoadFailed, Row, Screen, strong, Txt } from '@/ui/kit';
import { BookingChip, live, route } from '@/ui/parts';

export default function Bookings() {
  const router = useRouter();
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: api.bookings, ...live() });
  const offers = useQuery({ queryKey: ['negotiations', 'passenger'], queryFn: () => api.negotiations('passenger'), ...live() });
  const refetch = () => { void bookings.refetch(); void offers.refetch(); };
  if (bookings.isPending || offers.isPending) return <Loading />;
  if (bookings.isError || offers.isError) return <LoadFailed error={bookings.error ?? offers.error} retry={refetch} />;
  const open = offers.data.items.filter((n) => n.turn);
  const now = bookings.data.items.filter((b) => isActive(b.status));
  const past = bookings.data.items.filter((b) => !isActive(b.status));

  const card = (b: Booking) => (
    <Card key={b.id} accent={isActive(b.status)} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} label={`${route(b.trip)}, booking ${b.reference}`}>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Txt style={strong}>{route(b.trip)}</Txt>
          <Txt kind="small">{dateTimeLabel(b.trip.departureAt)} · {seatsLabel(b.seats)}</Txt>
        </View>
        <Txt style={strong}>{naira(b.totalKobo)}</Txt>
      </Row>
      <Row style={{ justifyContent: 'space-between' }}><BookingChip b={b} /><Txt kind="small">{b.reference}</Txt></Row>
    </Card>
  );

  return (
    <Screen onRefresh={refetch}>
      <Txt kind="title">My trips</Txt>
      {open.length ? <Txt kind="heading">Offers</Txt> : null}
      {open.map((n) => (
        <Card key={n.id} onPress={() => router.push({ pathname: '/offer/[id]', params: { id: n.id } })} label={`Offer on ${route(n.trip)}`}>
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Txt style={strong}>{route(n.trip)}</Txt>
              <Txt kind="small">{dateTimeLabel(n.trip.departureAt)} · {n.trip.driver.displayName}</Txt>
            </View>
            <Txt style={strong}>{naira(n.currentAmountPerSeatKobo)}</Txt>
          </Row>
          <Chip {...negotiationLook(n)} />
        </Card>
      ))}
      {now.length ? <Txt kind="heading">Coming up</Txt> : null}
      {now.map(card)}
      {past.length ? <Txt kind="heading">Past</Txt> : null}
      {past.map(card)}
      {!open.length && !bookings.data.items.length ? (
        <Empty icon="ticket-outline" title="No bookings yet" body="Find a ride and book a seat." action={<Button title="Find a ride" onPress={() => router.navigate('/')} />} />
      ) : null}
    </Screen>
  );
}
