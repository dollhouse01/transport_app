import { useRouter } from 'expo-router';
import { useState } from 'react';
import type { Vehicle } from '@/api/contract';
import { addDays, dateTimeLabel, parseNaira, watDate, watInstant } from '@/lib/format';
import { api, useConfig } from '@/state/session';
import { useAction } from '@/state/useAction';
import { DriverGate } from '@/ui/DriverGate';
import { Button, Card, Field, Loading, LoadFailed, Notice, Row, Screen, Select, Stepper, Txt } from '@/ui/kit';
import { carLabel, DayPicker, Problem, TIMES } from '@/ui/parts';

const HOURS = [0.25, 0.5, 0.75, ...Array.from({ length: 30 }, (_, i) => (i + 2) / 2)].map((h) => ({ value: String(h), label: `${h >= 1 ? `${Math.floor(h)} h` : ''}${h % 1 ? ` ${(h % 1) * 60} min` : ''}`.trim() }));

export default function Post() {
  return <DriverGate title="Post a trip">{(vehicles) => <PostForm vehicles={vehicles} />}</DriverGate>;
}

const blank = () => ({ from: null as string | null, to: null as string | null, date: addDays(watDate(), 1), time: '07:00', hours: null as string | null, price: '', pickup: '', dropoff: '', luggage: '', notes: '' });

function PostForm({ vehicles }: { vehicles: Vehicle[] }) {
  const router = useRouter();
  const config = useConfig();
  const [f, setF] = useState(blank);
  const [vehicleId, setVehicleId] = useState(vehicles[0].id);
  const vehicle = vehicles.find((v) => v.id === vehicleId) ?? vehicles[0];
  const [seats, setSeats] = useState(Math.min(3, vehicle.capacity));
  const [checked, setChecked] = useState(false);
  /** When Publish was last pressed: the moment the departure is compared with. */
  const [pressedAt, setPressedAt] = useState(0);
  const set = <K extends keyof ReturnType<typeof blank>>(k: K) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const city = (id: string | null) => config.data?.cities.find((c) => c.id === id);
  const departureAt = watInstant(f.date, f.time);
  const arrival = f.hours ? new Date(Date.parse(departureAt) + Number(f.hours) * 3600000).toISOString() : null;
  const fare = parseNaira(f.price);
  const errors = {
    from: f.from ? null : 'Choose a city.',
    to: !f.to ? 'Choose a city.' : city(f.from)?.state === city(f.to)?.state ? 'Choose a city in another state.' : null,
    time: Date.parse(departureAt) > pressedAt ? null : 'Choose a time that is still to come.',
    hours: f.hours ? null : 'Choose the journey time.',
    price: fare ? null : 'Enter a whole amount in naira.',
    pickup: f.pickup.trim() ? null : 'Say where you pick up.',
    dropoff: f.dropoff.trim() ? null : 'Say where you drop off.',
  };
  const show = (k: keyof typeof errors) => (checked ? errors[k] : null);

  const publish = useAction(() => api.createTrip({
    vehicleId: vehicle.id, originCityId: f.from!, destinationCityId: f.to!, pickup: { name: f.pickup.trim() }, dropoff: { name: f.dropoff.trim() }, departureAt,
    estimatedArrivalAt: arrival!, seats, farePerSeatKobo: fare!, luggageAllowance: f.luggage.trim() || undefined, notes: f.notes.trim() || undefined,
  }), (t) => {
    setF(blank());
    setChecked(false);
    router.navigate('/driving');
    router.push({ pathname: '/drive/[id]', params: { id: t.id } });
  });

  const submit = () => {
    const now = Date.now();
    setChecked(true);
    setPressedAt(now);
    if (Date.parse(departureAt) > now && Object.values({ ...errors, time: null }).every((e) => !e)) publish.mutate();
  };

  if (config.isPending) return <Loading />;
  if (config.isError) return <LoadFailed error={config.error} retry={() => void config.refetch()} />;
  const cities = config.data.cities.map((c) => ({ value: c.id, label: c.name, detail: c.state }));

  return (
    <Screen>
      <Txt kind="title">Post a trip</Txt>
      <Card style={{ gap: 14 }}>
        <Row style={{ alignItems: 'flex-start' }}>
          <Select search label="From" value={f.from} options={cities} onChange={set('from')} placeholder="City" error={show('from')} />
          <Select search label="To" value={f.to} options={cities} onChange={set('to')} placeholder="City" error={show('to')} />
        </Row>
        <DayPicker value={f.date} onChange={set('date')} />
        <Row style={{ alignItems: 'flex-start' }}>
          <Select label="Departure" value={f.time} options={TIMES} onChange={set('time')} error={show('time')} />
          <Select label="Journey time" value={f.hours} options={HOURS} onChange={set('hours')} error={show('hours')} />
        </Row>
        {arrival ? <Txt kind="small">Arrives about {dateTimeLabel(arrival)}</Txt> : null}
        <Select label="Vehicle" value={vehicle.id} options={vehicles.map((v) => ({ value: v.id, label: carLabel(v), detail: v.plateNumber }))}
          onChange={(v) => { setVehicleId(v); setSeats((s) => Math.min(s, vehicles.find((x) => x.id === v)?.capacity ?? s)); }} />
        <Row style={{ alignItems: 'flex-start' }}>
          <Stepper label="Seats" value={seats} max={vehicle.capacity} onChange={setSeats} />
          <Field label="Price per seat (₦)" value={f.price} onChangeText={set('price')} keyboardType="number-pad" error={show('price')} placeholder="12000" />
        </Row>
        <Field label="Pickup point" value={f.pickup} onChangeText={set('pickup')} error={show('pickup')} placeholder="Jabi Motor Park" hint="Use a public place, not your home address." />
        <Field label="Drop-off point" value={f.dropoff} onChangeText={set('dropoff')} error={show('dropoff')} placeholder="Wurukum Roundabout" />
        <Field label="Luggage (optional)" value={f.luggage} onChangeText={set('luggage')} placeholder="One bag per person" maxLength={120} />
        <Field label="Trip notes (optional)" value={f.notes} onChangeText={set('notes')} multiline maxLength={500} />
        {checked && Object.values(errors).some(Boolean) ? <Notice tone="bad">Check the fields marked in red.</Notice> : null}
        <Problem of={publish.error} />
        <Button title="Publish trip" busy={publish.isPending} onPress={submit} />
      </Card>
      <Txt kind="small">Once published, your trip shows up in passenger search. Passengers can book at your price or send offers.</Txt>
    </Screen>
  );
}
