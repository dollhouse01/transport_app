import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { Vehicle, VehicleDocumentInput, VehicleDocumentType, VehicleRequest } from '@/api/contract';
import { watDate } from '@/lib/format';
import { parseDate } from '@/lib/validate';
import { api } from '@/state/session';
import { useAction } from '@/state/useAction';
import { useVehicles } from '@/ui/DriverGate';
import { Button, Field, Loading, Notice, Row, Screen, Stepper, Txt } from '@/ui/kit';
import { PhotoField, Problem } from '@/ui/parts';

const PAPERS: { type: VehicleDocumentType; label: string; expires?: boolean; optional?: boolean }[] = [
  { type: 'registration', label: 'Vehicle registration' },
  { type: 'insurance', label: 'Insurance certificate', expires: true },
  { type: 'roadworthiness', label: 'Roadworthiness certificate', expires: true },
  { type: 'ownership', label: 'Proof of ownership, or permission to use the car', optional: true },
  { type: 'photo', label: 'Photo of the car with its plate', optional: true },
];

export default function VehicleScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const vehicles = useVehicles();
  if (id && vehicles.isPending) return <Loading />;
  return <Form old={vehicles.data?.find((v) => v.id === id)} />;
}

const toText = (iso: string | null | undefined) => (iso ? iso.split('-').reverse().join('/') : '');

function Form({ old }: { old?: Vehicle }) {
  const router = useRouter();
  const [f, setF] = useState({ make: old?.make ?? '', model: old?.model ?? '', year: old ? String(old.year) : '', colour: old?.colour ?? '', plate: old?.plateNumber ?? '' });
  const [capacity, setCapacity] = useState(old?.capacity ?? 3);
  const [papers, setPapers] = useState<Partial<Record<VehicleDocumentType, { fileId?: string; expires: string }>>>(
    () => Object.fromEntries((old?.documents ?? []).map((d) => [d.type, { fileId: d.fileId, expires: toText(d.expiresOn) }])));
  const [checked, setChecked] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const paper = (type: VehicleDocumentType, patch: { fileId?: string; expires?: string }) => setPapers((p) => ({ ...p, [type]: { expires: '', ...p[type], ...patch } }));
  const thisYear = Number(watDate().slice(0, 4));
  const errors: Record<string, string | null> = {
    make: f.make.trim() ? null : 'Enter the make.', model: f.model.trim() ? null : 'Enter the model.', colour: f.colour.trim() ? null : 'Enter the colour.',
    year: /^\d{4}$/.test(f.year) && Number(f.year) >= 1980 && Number(f.year) <= thisYear + 1 ? null : 'Enter a year.',
    plate: f.plate.replace(/[^a-z0-9]/gi, '').length >= 5 ? null : 'Enter the plate number.',
  };
  const expiryError = (type: VehicleDocumentType) => {
    const iso = parseDate(papers[type]?.expires ?? '');
    return !iso ? 'Enter the date as DD/MM/YYYY.' : iso <= watDate() ? 'This document has expired.' : null;
  };
  const show = (k: string) => (checked ? errors[k] : null);
  const missing = PAPERS.filter((p) => !p.optional && !papers[p.type]?.fileId);
  const ok = Object.values(errors).every((e) => !e) && !missing.length && PAPERS.every((p) => !p.expires || !expiryError(p.type));

  const save = useAction(() => {
    const documents = PAPERS.flatMap((p): VehicleDocumentInput[] => {
      const got = papers[p.type];
      return got?.fileId ? [{ type: p.type, fileId: got.fileId, ...(p.expires ? { expiresOn: parseDate(got.expires)! } : {}) }] : [];
    });
    const input: VehicleRequest = {
      make: f.make.trim(), model: f.model.trim(), year: Number(f.year), colour: f.colour.trim(), plateNumber: f.plate.trim().toUpperCase(), capacity, documents,
    };
    return old ? api.updateVehicle(old.id, input) : api.addVehicle(input);
  }, () => router.back());

  return (
    <Screen edges={['bottom']}>
      {old?.reason ? <Notice tone="bad" title="What our team said">{old.reason}</Notice> : null}
      <Row style={{ alignItems: 'flex-start' }}>
        <Field label="Make" value={f.make} onChangeText={set('make')} error={show('make')} placeholder="Toyota" />
        <Field label="Model" value={f.model} onChangeText={set('model')} error={show('model')} placeholder="Camry" />
      </Row>
      <Row style={{ alignItems: 'flex-start' }}>
        <Field label="Year" value={f.year} onChangeText={set('year')} error={show('year')} keyboardType="number-pad" maxLength={4} />
        <Field label="Colour" value={f.colour} onChangeText={set('colour')} error={show('colour')} />
      </Row>
      <Row style={{ alignItems: 'flex-start' }}>
        <Field label="Plate number" value={f.plate} onChangeText={set('plate')} error={show('plate')} autoCapitalize="characters" />
        <Stepper label="Passenger seats" value={capacity} max={14} onChange={setCapacity} />
      </Row>
      <Txt kind="heading">Papers</Txt>
      {PAPERS.map((p) => (
        <View key={p.type} style={{ gap: 8 }}>
          <PhotoField label={p.optional ? `${p.label} (optional)` : p.label} purpose="vehicle" value={papers[p.type]?.fileId ?? null} onChange={(fileId) => paper(p.type, { fileId })} />
          {p.expires ? <Field label={`${p.label.split(' ')[0]} expiry date`} value={papers[p.type]?.expires ?? ''} onChangeText={(expires) => paper(p.type, { expires })} error={checked ? expiryError(p.type) : null} placeholder="DD/MM/YYYY" keyboardType="numbers-and-punctuation" /> : null}
        </View>
      ))}
      {checked && missing.length ? <Notice tone="bad">Still needed: {missing.map((p) => p.label.toLowerCase()).join(', ')}.</Notice> : null}
      <Problem of={save.error} />
      <Button title="Send for review" busy={save.isPending} onPress={() => { setChecked(true); if (ok) save.mutate(); }} />
    </Screen>
  );
}
