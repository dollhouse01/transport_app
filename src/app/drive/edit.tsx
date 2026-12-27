import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import type { Trip, UpdateTripRequest } from '@/api/contract';
import { parseNaira } from '@/lib/format';
import { api } from '@/state/session';
import { useAction } from '@/state/useAction';
import { useVehicles } from '@/ui/DriverGate';
import { Button, Field, Loading, LoadFailed, Notice, Row, Screen, Stepper } from '@/ui/kit';
import { Problem } from '@/ui/parts';

export default function EditTrip() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['trip', id], queryFn: () => api.trip(id) });
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadFailed error={q.error} retry={() => void q.refetch()} />;
  return <Form t={q.data} />;
}

function Form({ t }: { t: Trip }) {
  const router = useRouter();
  const vehicles = useVehicles();
  const [seats, setSeats] = useState(t.seatsTotal);
  const [f, setF] = useState({ price: String(t.farePerSeatKobo / 100), pickup: t.pickup.name, dropoff: t.dropoff.name, luggage: t.luggageAllowance ?? '', notes: t.notes ?? '' });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const taken = t.seatsTotal - t.seatsAvailable;
  const capacity = Math.max(t.seatsTotal, ...(vehicles.data ?? []).filter((v) => v.make === t.vehicle.make && v.model === t.vehicle.model && v.year === t.vehicle.year).map((v) => v.capacity));
  const fare = parseNaira(f.price);
  const save = useAction(() => {
    // Only what changed: once seats are booked, sending the price or places at all is refused.
    const patch: UpdateTripRequest = {};
    if (seats !== t.seatsTotal) patch.seats = seats;
    if (f.luggage.trim() !== (t.luggageAllowance ?? '')) patch.luggageAllowance = f.luggage.trim();
    if (f.notes.trim() !== (t.notes ?? '')) patch.notes = f.notes.trim();
    if (fare !== t.farePerSeatKobo) patch.farePerSeatKobo = fare!;
    if (f.pickup.trim() !== t.pickup.name) patch.pickup = { name: f.pickup.trim() };
    if (f.dropoff.trim() !== t.dropoff.name) patch.dropoff = { name: f.dropoff.trim() };
    return api.updateTrip(t.id, patch);
  }, () => router.back());
  return (
    <Screen edges={['bottom']}>
      {taken ? <Notice tone="plain" title={`${taken} ${taken === 1 ? 'seat is' : 'seats are'} booked`}>You can still change the seats, luggage and notes. To change the price, time or places, cancel this trip and post a new one.</Notice> : null}
      <Row><Stepper label="Seats" value={seats} min={Math.max(1, taken)} max={capacity} onChange={setSeats} /></Row>
      {!taken ? (
        <>
          <Field label="Price per seat (₦)" value={f.price} onChangeText={set('price')} keyboardType="number-pad" error={fare ? null : 'Enter a whole amount in naira.'} />
          <Field label="Pickup point" value={f.pickup} onChangeText={set('pickup')} error={f.pickup.trim() ? null : 'Say where you pick up.'} />
          <Field label="Drop-off point" value={f.dropoff} onChangeText={set('dropoff')} error={f.dropoff.trim() ? null : 'Say where you drop off.'} />
        </>
      ) : null}
      <Field label="Luggage" value={f.luggage} onChangeText={set('luggage')} maxLength={120} />
      <Field label="Trip notes" value={f.notes} onChangeText={set('notes')} multiline maxLength={500} />
      <Problem of={save.error} />
      <Button title="Save changes" busy={save.isPending} disabled={!fare || !f.pickup.trim() || !f.dropoff.trim()} onPress={() => save.mutate()} />
    </Screen>
  );
}
