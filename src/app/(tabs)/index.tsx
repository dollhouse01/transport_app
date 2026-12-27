import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';
import type { TripSearchQuery } from '@/api/contract';
import { addDays, parseNaira, watDate } from '@/lib/format';
import { api, useConfig } from '@/state/session';
import { Button, Card, Empty, Field, Icon, Loading, LoadFailed, Row, Screen, Select, Sheet, Stepper, Txt } from '@/ui/kit';
import { DayPicker, live, TIMES, TripCard } from '@/ui/parts';
import { colors } from '@/ui/theme';

type Filters = Pick<TripSearchQuery, 'maxFareKobo' | 'departAfter' | 'departBefore' | 'minRating' | 'sort'>;
const ANY = { value: '', label: 'Any time' };

export default function FindRide() {
  const router = useRouter();
  const config = useConfig();
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [date, setDate] = useState(() => addDays(watDate(), 1));
  const [seats, setSeats] = useState(1);
  const [filters, setFilters] = useState<Filters>({ sort: 'departure' });
  const [draft, setDraft] = useState<Filters | null>(null);
  const [price, setPrice] = useState('');

  const query = { from: from ?? '', to: to ?? '', date, seats, ...filters };
  const ready = !!from && !!to && from !== to;
  const trips = useQuery({ queryKey: ['search', query], queryFn: () => api.searchTrips(query), enabled: ready, ...live(60000) });

  if (config.isPending) return <Loading />;
  if (config.isError) return <LoadFailed error={config.error} retry={() => void config.refetch()} />;
  const cities = config.data.cities.map((c) => ({ value: c.id, label: c.name, detail: c.state }));
  const on = [filters.maxFareKobo, filters.departAfter, filters.departBefore, filters.minRating].filter(Boolean).length;
  const apply = () => {
    setFilters({ ...draft, maxFareKobo: parseNaira(price) ?? undefined });
    setDraft(null);
  };

  return (
    <Screen onRefresh={ready ? () => void trips.refetch() : undefined}>
      <Txt kind="title">Find a ride</Txt>
      <Card>
        <Row style={{ alignItems: 'flex-end' }}>
          <Select search label="From" value={from} options={cities} onChange={setFrom} placeholder="City" />
          <Pressable accessibilityRole="button" accessibilityLabel="Swap cities" onPress={() => { setFrom(to); setTo(from); }} style={{ width: 32, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="swap-horizontal" color={colors.green} />
          </Pressable>
          <Select search label="To" value={to} options={cities} onChange={setTo} placeholder="City" />
        </Row>
        <DayPicker value={date} onChange={setDate} />
        <Row style={{ alignItems: 'flex-end' }}>
          <Stepper label="Seats" value={seats} max={8} onChange={setSeats} />
          <Button style={{ flex: 1 }} kind="plain" icon="options-outline" title={on ? `Filters (${on})` : 'Filters'} onPress={() => { setPrice(filters.maxFareKobo ? String(filters.maxFareKobo / 100) : ''); setDraft(filters); }} />
        </Row>
      </Card>

      {!ready ? (
        <Empty icon="map-outline" title={from && from === to ? 'Choose two different cities' : 'Where are you going?'} body={from && from === to ? undefined : 'Pick the two cities and a date to see trips.'} />
      ) : trips.isPending ? <Loading /> : trips.isError ? <LoadFailed error={trips.error} retry={() => void trips.refetch()} />
        : trips.data.items.length === 0 ? <Empty icon="car-outline" title="No trips on this day" body={on ? 'Try another date, or remove some filters.' : 'Try another date or fewer seats.'} />
          : (
            <>
              <Txt kind="heading">{trips.data.total} {trips.data.total === 1 ? 'trip' : 'trips'} available</Txt>
              {trips.data.items.map((t) => <TripCard key={t.id} trip={t} onPress={() => router.push({ pathname: '/trip/[id]', params: { id: t.id, seats } })} />)}
            </>
          )}

      {draft ? (
        <Sheet open onClose={() => setDraft(null)} title="Filters">
          <Select label="Sort by" value={draft.sort ?? 'departure'} onChange={(v) => setDraft({ ...draft, sort: v as Filters['sort'] })}
            options={[{ value: 'departure', label: 'Earliest first' }, { value: 'fare', label: 'Lowest fare first' }, { value: 'rating', label: 'Best rated first' }]} />
          <Row style={{ alignItems: 'flex-start' }}>
            <Select label="Leaves after" value={draft.departAfter ?? ''} options={[ANY, ...TIMES]} onChange={(v) => setDraft({ ...draft, departAfter: v || undefined })} />
            <Select label="Leaves before" value={draft.departBefore ?? ''} options={[ANY, ...TIMES]} onChange={(v) => setDraft({ ...draft, departBefore: v || undefined })} />
          </Row>
          <Field label="Highest fare per seat (₦)" value={price} onChangeText={setPrice} keyboardType="number-pad" placeholder="Any" />
          <Select label="Driver rating" value={String(draft.minRating ?? '')} onChange={(v) => setDraft({ ...draft, minRating: v ? Number(v) : undefined })}
            options={[{ value: '', label: 'Any rating' }, { value: '4', label: '4 stars or more' }, { value: '4.5', label: '4.5 stars or more' }]} />
          <Row>
            <Button style={{ flex: 1 }} kind="plain" title="Clear" onPress={() => { setFilters({ sort: 'departure' }); setDraft(null); }} />
            <Button style={{ flex: 1 }} title="Show trips" onPress={apply} />
          </Row>
        </Sheet>
      ) : null}
    </Screen>
  );
}
