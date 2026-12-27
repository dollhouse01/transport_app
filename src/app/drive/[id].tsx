import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { Booking } from '@/api/contract';
import { dateTimeLabel, naira, seatsLabel } from '@/lib/format';
import { tripLook } from '@/lib/status';
import { api, demo } from '@/state/session';
import { currentPosition } from '@/state/TripTracker';
import { useAction } from '@/state/useAction';
import { Button, Card, Chip, Field, Loading, LoadFailed, Notice, Row, Screen, Sheet, strong, Txt } from '@/ui/kit';
import { Avatar, BookingChip, Fare, live, Problem, ReasonSheet, route, TripPlaces } from '@/ui/parts';
import { Sos } from '@/ui/Sos';

const REASONS = ['My plans changed', 'Problem with the car', 'I am unwell', 'Road or weather conditions', 'Another reason'];

export default function DriveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => api.trip(id), ...live() });
  const riders = useQuery({ queryKey: ['trip-bookings', id], queryFn: () => api.tripBookings(id), ...live() });
  const [sheet, setSheet] = useState<'cancel' | 'start' | 'complete' | null>(null);
  const [noPosition, setNoPosition] = useState(false);
  const close = () => setSheet(null);

  const start = useAction(async () => {
    const at = await currentPosition();
    setNoPosition(!at);
    return api.startTrip(id, at ?? undefined);
  }, close);
  const complete = useAction(() => api.completeTrip(id), close);
  const cancel = useAction((reason: string) => api.cancelTrip(id, reason), close);

  if (trip.isPending || riders.isPending) return <Loading />;
  if (trip.isError || riders.isError) return <LoadFailed error={trip.error ?? riders.error} retry={() => { void trip.refetch(); void riders.refetch(); }} />;
  const t = trip.data;
  const active = riders.data.filter((b) => !['expired', 'cancelled'].includes(b.status));
  const count = (s: Booking['status']) => active.filter((b) => b.status === s).length;
  const before = t.status === 'published' || t.status === 'full';
  const aboard = count('checked_in');
  const missing = count('confirmed');

  return (
    <Screen edges={['bottom']} onRefresh={() => { void trip.refetch(); void riders.refetch(); }}>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Txt kind="title">{route(t)}</Txt>
          <Txt kind="small">{dateTimeLabel(t.departureAt)} · {t.seatsAvailable} of {t.seatsTotal} seats left</Txt>
        </View>
        <Chip {...tripLook[t.status]} />
      </Row>

      <Txt kind="heading">Passengers</Txt>
      {active.length === 0 ? <Notice tone="plain" title="No bookings yet">You&apos;ll be told when someone books or makes an offer.</Notice> : null}
      {active.map((b) => <Rider key={b.id} b={b} />)}

      {before && active.length ? (
        <>
          <Txt kind="small">{aboard ? `${aboard} checked in${missing ? `, ${missing} still to board` : ''}.` : 'At the pickup point, check each passenger in with their boarding code. Then start the journey.'}</Txt>
          <Button title="Start journey" icon="play" disabled={!aboard} onPress={() => { start.reset(); setSheet('start'); }} />
        </>
      ) : null}
      {t.status === 'in_progress' ? (
        <>
          <Notice title="Journey in progress">{noPosition ? "Your position isn't being shared, because location is off or not allowed. Turn it on in your phone settings." : 'Your boarded passengers can see your position while InterRide is open on this phone. Sharing stops when you complete the journey.'}</Notice>
          <Button title="Complete journey" icon="flag" onPress={() => { complete.reset(); setSheet('complete'); }} />
        </>
      ) : null}
      {t.status === 'in_progress' || (before && aboard) ? <Sos tripId={id} /> : null}

      <Card style={{ gap: 14 }}>
        <Row style={{ justifyContent: 'space-between' }}><Txt kind="label">Listed price</Txt><Fare kobo={t.farePerSeatKobo} /></Row>
        <TripPlaces trip={t} />
      </Card>
      {before ? (
        <>
          <Button title="Edit trip" kind="plain" icon="create-outline" onPress={() => router.push({ pathname: '/drive/edit', params: { id } })} />
          <Button title="Cancel trip" kind="link" onPress={() => { cancel.reset(); setSheet('cancel'); }} />
        </>
      ) : null}

      <Sheet open={sheet === 'start'} onClose={close} title="Start the journey?">
        <Txt>{seatsLabel(active.filter((b) => b.status === 'checked_in').reduce((n, b) => n + b.seats, 0))} on board.{missing ? ` ${missing} paid ${missing === 1 ? 'passenger has' : 'passengers have'} not boarded.` : ''}</Txt>
        <Txt kind="small">Your phone will ask for your location, so boarded passengers can follow the trip.</Txt>
        <Problem of={start.error} />
        <Button title="Start journey" busy={start.isPending} onPress={() => start.mutate()} />
      </Sheet>
      <Sheet open={sheet === 'complete'} onClose={close} title="Complete the journey?">
        <Txt>Confirm that you are at {t.dropoff.name} and every passenger has been dropped off. They will be asked to confirm too.</Txt>
        <Problem of={complete.error} />
        <Button title="Yes, complete journey" busy={complete.isPending} onPress={() => complete.mutate()} />
      </Sheet>
      {sheet === 'cancel' ? <ReasonSheet open onClose={close} title="Cancel this trip?" body={active.some((b) => b.confirmedAt) ? 'Everyone who paid is told and gets all their money back.' : 'Your trip will be removed from search.'} reasons={REASONS} confirm="Cancel trip" busy={cancel.isPending} error={cancel.error} onConfirm={(r) => cancel.mutate(r)} /> : null}
    </Screen>
  );
}

function Rider({ b }: { b: Booking }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const checkIn = useAction(() => api.checkIn(b.id, code), () => setOpen(false));
  const absent = useAction(() => api.markNoShow(b.id));
  const demoCode = useQuery({ queryKey: ['demo-code', b.id], queryFn: () => demo!.demoBoardingCode(b.id), enabled: open && !!demo });
  return (
    <Card>
      <Row>
        <Avatar fileId={b.passenger.photoFileId} name={b.passenger.displayName} />
        <View style={{ flex: 1 }}>
          <Txt style={strong}>{b.passenger.displayName}</Txt>
          <Txt kind="small">{seatsLabel(b.seats)} · {naira(b.fareTotalKobo)}</Txt>
          <Txt kind="small">{b.reference}</Txt>
        </View>
        <BookingChip b={b} />
      </Row>
      {b.can.checkIn || b.can.message ? (
        <Row>
          {b.can.checkIn ? <Button style={{ flex: 1 }} title="Check in" onPress={() => { checkIn.reset(); setCode(''); setOpen(true); }} /> : null}
          {b.can.message ? <Button style={{ flex: 1 }} title="Message" kind="plain" onPress={() => router.push({ pathname: '/chat/[id]', params: { id: b.id } })} /> : null}
        </Row>
      ) : null}
      {b.can.markNoShow ? <Button title="Passenger didn't come" kind="plain" busy={absent.isPending} onPress={() => absent.mutate()} /> : null}
      {b.can.review ? <Button title="Rate passenger" kind="offer" onPress={() => router.push({ pathname: '/review/[id]', params: { id: b.id } })} /> : null}
      <Problem of={absent.error} />
      <Sheet open={open} onClose={() => setOpen(false)} title={`Check in ${b.passenger.displayName}`}>
        <Txt>Ask the passenger to read you their boarding code.</Txt>
        {demoCode.data ? <Notice tone="wait">Demo: the passenger reads out {demoCode.data}.</Notice> : null}
        <Field label="Boarding code" value={code} onChangeText={(v) => setCode(v.trim().toUpperCase())} keyboardType="number-pad" maxLength={8} autoFocus style={{ fontSize: 24, letterSpacing: 6 }} />
        <Problem of={checkIn.error} />
        <Button title="Check in" disabled={code.length < 4} busy={checkIn.isPending} onPress={() => checkIn.mutate()} />
      </Sheet>
    </Card>
  );
}
