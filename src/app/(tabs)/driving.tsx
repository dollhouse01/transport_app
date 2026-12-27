import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import type { Trip } from '@/api/contract';
import { dateTimeLabel, naira } from '@/lib/format';
import { tripLook } from '@/lib/status';
import { api } from '@/state/session';
import { DriverGate } from '@/ui/DriverGate';
import { Button, Card, Chip, Empty, Loading, LoadFailed, Row, Screen, strong, Txt } from '@/ui/kit';
import { live, route } from '@/ui/parts';

export default function Driving() {
  return <DriverGate title="Your trips">{() => <List />}</DriverGate>;
}

function List() {
  const router = useRouter();
  const q = useQuery({ queryKey: ['my-trips'], queryFn: api.myTrips, ...live() });
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadFailed error={q.error} retry={() => void q.refetch()} />;
  const done = (t: Trip) => t.status === 'completed' || t.status === 'cancelled';
  const next = q.data.items.filter((t) => !done(t)).sort((a, b) => a.departureAt.localeCompare(b.departureAt));
  const past = q.data.items.filter(done);
  const card = (t: Trip) => (
    <Card key={t.id} accent={!done(t)} onPress={() => router.push({ pathname: '/drive/[id]', params: { id: t.id } })} label={`${route(t)}, ${dateTimeLabel(t.departureAt)}`}>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Txt style={strong}>{route(t)}</Txt>
          <Txt kind="small">{dateTimeLabel(t.departureAt)}</Txt>
          <Txt kind="small">{t.seatsAvailable} of {t.seatsTotal} seats left · {naira(t.farePerSeatKobo)}</Txt>
        </View>
        <Chip {...tripLook[t.status]} />
      </Row>
    </Card>
  );
  return (
    <Screen onRefresh={() => void q.refetch()}>
      <Txt kind="title">Your trips</Txt>
      {next.map(card)}
      {past.length ? <Txt kind="heading">Past</Txt> : null}
      {past.map(card)}
      {!q.data.items.length ? <Empty icon="car-outline" title="No trips yet" body="Post a journey you are already making and share the empty seats." action={<Button title="Post a trip" onPress={() => router.navigate('/post')} />} /> : null}
    </Screen>
  );
}
