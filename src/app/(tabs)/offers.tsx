import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import type { Negotiation } from '@/api/contract';
import { dateTimeLabel, naira, seatsLabel } from '@/lib/format';
import { negotiationLook } from '@/lib/status';
import { api } from '@/state/session';
import { useAction } from '@/state/useAction';
import { DriverGate } from '@/ui/DriverGate';
import { Button, Card, Chip, Empty, Loading, LoadFailed, Row, Screen, strong, Txt } from '@/ui/kit';
import { Fare, live, Problem, route } from '@/ui/parts';

export default function Offers() {
  return <DriverGate title="Offers">{() => <List />}</DriverGate>;
}

function List() {
  const router = useRouter();
  const q = useQuery({ queryKey: ['negotiations', 'driver'], queryFn: () => api.negotiations('driver'), ...live() });
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadFailed error={q.error} retry={() => void q.refetch()} />;
  const open = q.data.items.filter((n) => n.turn).sort((a, b) => Number(b.turn === 'driver') - Number(a.turn === 'driver'));
  const closed = q.data.items.filter((n) => !n.turn);
  return (
    <Screen onRefresh={() => void q.refetch()}>
      <Txt kind="title">Offers</Txt>
      {open.map((n) => <OfferCard key={n.id} n={n} />)}
      {!open.length ? <Empty icon="pricetags-outline" title="No open offers" body="Offers on your trips appear here." action={!closed.length ? <Button title="Post a trip" onPress={() => router.navigate('/post')} /> : null} /> : null}
      {closed.length ? <Txt kind="heading">Earlier</Txt> : null}
      {closed.map((n) => <OfferCard key={n.id} n={n} />)}
    </Screen>
  );
}

function OfferCard({ n }: { n: Negotiation }) {
  const router = useRouter();
  const open = () => router.push({ pathname: '/offer/[id]', params: { id: n.id } });
  const accept = useAction(() => api.accept(n.id));
  const decline = useAction(() => api.decline(n.id));
  const busy = accept.isPending || decline.isPending;
  return (
    <Card onPress={open} label={`Offer from ${n.passenger.displayName}, ${naira(n.currentAmountPerSeatKobo)} per seat`}>
      <View>
        <Row><Txt style={[strong, { flex: 1 }]}>{n.passenger.displayName}</Txt><Fare kobo={n.currentAmountPerSeatKobo} /></Row>
        <Txt kind="small">{route(n.trip)}, {dateTimeLabel(n.trip.departureAt)}</Txt>
        <Txt kind="small">{seatsLabel(n.seats)} · listed {naira(n.trip.farePerSeatKobo)}</Txt>
      </View>
      {n.can.accept ? (
        <Row>
          <Button style={{ flex: 1 }} title="Accept" busy={accept.isPending} disabled={busy} onPress={() => accept.mutate()} />
          {n.can.counter ? <Button style={{ flex: 1 }} title="Counter" kind="offer" disabled={busy} onPress={open} /> : null}
          <Button style={{ flex: 1 }} title="Decline" kind="plain" busy={decline.isPending} disabled={busy} onPress={() => decline.mutate()} />
        </Row>
      ) : <Chip {...negotiationLook(n)} />}
      <Problem of={accept.error ?? decline.error} />
    </Card>
  );
}
