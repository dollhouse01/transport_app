import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import type { Trip } from '@/api/contract';
import { agoLabel, timeLabel } from '@/lib/format';
import { api } from '@/state/session';
import { Button, Card, Icon, Row, strong, Txt } from './kit';
import { live } from './parts';
import { colors } from './theme';

const OLD_AFTER_MS = 3 * 60000;

/** The car's last known place, always with the time it was taken. */
export function LastPosition({ trip }: { trip: Trip }) {
  const q = useQuery({ queryKey: ['location', trip.id], queryFn: () => api.tripLocation(trip.id), ...live(20000) });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);
  const at = q.data;
  const old = at ? now - Date.parse(at.recordedAt) > OLD_AFTER_MS : false;
  return (
    <Card>
      <Row><Icon name="car-sport-outline" color={colors.green} /><Txt style={strong}>On the way to {trip.destination.name}</Txt></Row>
      <Txt kind="small">{trip.startedAt ? `Started at ${timeLabel(trip.startedAt)}. ` : ''}Expected about {timeLabel(trip.estimatedArrivalAt)}.</Txt>
      {at ? (
        <>
          <Txt kind="small" style={old ? { color: colors.red } : undefined}>{old ? 'Not live: ' : ''}Last position {agoLabel(at.recordedAt, now)}{old ? '. The driver’s phone may be out of coverage.' : '.'}</Txt>
          <Button title="See on map" kind="plain" icon="map-outline" onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${at.lat},${at.lng}`)} />
        </>
      ) : <Txt kind="small">{q.isError ? "The car's position can't be loaded right now." : 'No position from the car yet.'}</Txt>}
    </Card>
  );
}
