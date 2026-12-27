import { useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { Booking, FilePurpose, PublicDriver, PublicUser, Trip } from '@/api/contract';
import { addDays, dateTimeLabel, dayLabel, naira, seatsLabel, watDate, watInstant } from '@/lib/format';
import { bookingLook } from '@/lib/status';
import { api, demo } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Card, Chip, Icon, Line, Notice, problem, Row, Sheet, strong, Txt } from './kit';
import { colors, font, radius, space } from './theme';

export const route = (t: Trip) => `${t.origin.name} to ${t.destination.name}`;
export const carLabel = (v: { make: string; model: string; year: number }) => `${v.make} ${v.model} ${v.year}`;

export const Fare = ({ kobo }: { kobo: number }) => <Txt kind="price">{naira(kobo)}<Txt kind="small">/seat</Txt></Txt>;

export const Rating = ({ of: u }: { of: PublicUser }) => (
  <Row style={{ gap: 4 }}>
    <Txt numberOfLines={1}>{u.displayName}</Txt>
    {u.rating !== null ? <><Icon name="star" size={14} /><Txt>{u.rating}</Txt></> : <Txt kind="small">New</Txt>}
  </Row>
);

export function TripCard({ trip, onPress }: { trip: Trip; onPress: () => void }) {
  return (
    <Card accent onPress={onPress} label={`${route(trip)}, ${dateTimeLabel(trip.departureAt)}, ${naira(trip.farePerSeatKobo)} per seat, ${trip.driver.displayName}`}>
      <View>
        <Row><Txt style={[strong, { flex: 1 }]}>{route(trip)}</Txt><Fare kobo={trip.farePerSeatKobo} /></Row>
        <Txt kind="small">{dateTimeLabel(trip.departureAt)} · {seatsLabel(trip.seatsAvailable)} left</Txt>
      </View>
      <Row style={{ justifyContent: 'space-between' }}>
        <Rating of={trip.driver} />
        <Txt kind="small" style={{ flexShrink: 1 }} numberOfLines={1}>{carLabel(trip.vehicle)}</Txt>
      </Row>
    </Card>
  );
}

export function DriverBlock({ driver, trip }: { driver: PublicDriver; trip: Trip }) {
  return (
    <View style={{ gap: space.xs }}>
      <Txt kind="label">Driver</Txt>
      <Row>
        <Avatar fileId={driver.photoFileId} name={driver.displayName} />
        <View style={{ flex: 1 }}>
          <Rating of={driver} />
          <Txt kind="small">{driver.completedTrips} {driver.completedTrips === 1 ? 'trip' : 'trips'} · {trip.vehicle.colour} {carLabel(trip.vehicle)}</Txt>
        </View>
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        {driver.idVerified ? <Chip label="ID verified" /> : null}
        {driver.licenceVerified ? <Chip label="Licence verified" /> : null}
        {trip.vehicle.verified ? <Chip label="Vehicle checked" /> : null}
      </Row>
    </View>
  );
}

export function Avatar({ fileId, name, size = 44 }: { fileId: string | null; name: string; size?: number }) {
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (fileId) return <Image source={api.fileSource(fileId)} style={box} accessibilityLabel={`Photo of ${name}`} />;
  return <View style={[box, styles.initial]}><Txt style={[strong, { color: colors.green, fontSize: size / 2.4 }]}>{name.slice(0, 1).toUpperCase()}</Txt></View>;
}

export const TripPlaces = ({ trip }: { trip: Trip }) => (
  <>
    <View><Txt kind="label">Pickup point</Txt><Txt>{trip.pickup.name}, {trip.origin.name}</Txt></View>
    <View><Txt kind="label">Drop-off point</Txt><Txt>{trip.dropoff.name}, {trip.destination.name}</Txt></View>
    {trip.luggageAllowance ? <View><Txt kind="label">Luggage</Txt><Txt>{trip.luggageAllowance}</Txt></View> : null}
    {trip.notes ? <View><Txt kind="label">Trip notes</Txt><Txt>{trip.notes}</Txt></View> : null}
  </>
);

export const PriceLines = ({ b }: { b: Pick<Booking, 'farePerSeatKobo' | 'seats' | 'fareTotalKobo' | 'feeKobo' | 'totalKobo'> }) => (
  <>
    <Line label={`${naira(b.farePerSeatKobo)} × ${seatsLabel(b.seats)}`} value={naira(b.fareTotalKobo)} />
    <Line label="Booking fee" value={naira(b.feeKobo)} />
    <Line strong label="Total" value={naira(b.totalKobo)} />
  </>
);

export const BookingChip = ({ b }: { b: Booking }) => <Chip {...bookingLook[b.status]} />;

export const Problem = ({ of: e }: { of: unknown }) => (e ? <Notice tone="bad">{problem(e)}</Notice> : null);

/** Today and the next month, in Nigerian days. */
export function DayPicker({ value, onChange, days = 30 }: { value: string; onChange: (date: string) => void; days?: number }) {
  const today = watDate();
  return (
    <View style={{ gap: space.xs }}>
      <Txt kind="label">Date</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {Array.from({ length: days }, (_, i) => addDays(today, i)).map((d, i) => {
          const on = d === value;
          const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayLabel(watInstant(d, '12:00'));
          return (
            <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => onChange(d)} style={[styles.day, on && styles.dayOn]}>
              <Txt style={{ ...font.bold, fontSize: 14, color: on ? colors.white : colors.ink }}>{label}</Txt>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
export const TIMES = Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`).map((t) => ({ value: t, label: t }));

/** Milliseconds until an instant, counting down each second. Never below zero. */
export function useTimeLeft(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  return until ? Math.max(0, Date.parse(until) - now) : 0;
}

/** Takes or picks a photo and uploads it at once, so a slow connection shows up here and not on the last button. */
export function PhotoField({ label, purpose, value, onChange, hint }: {
  label: string; purpose: FilePurpose; value: string | null; onChange: (fileId: string) => void; hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [denied, setDenied] = useState(false);
  const upload = useAction((a: ImagePicker.ImagePickerAsset) => api.upload({
    uri: a.uri, name: a.fileName ?? `${purpose}.jpg`, mimeType: a.mimeType ?? 'image/jpeg',
  }, purpose), (f) => onChange(f.id));

  const pick = async (from: 'camera' | 'library') => {
    setDenied(false);
    if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) { setOpen(false); setDenied(true); return; }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
    const res = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    setOpen(false);
    if (!res.canceled) upload.mutate(res.assets[0]);
  };

  return (
    <View style={{ gap: space.xs }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? 'added, tap to replace' : 'add photo'}`} disabled={upload.isPending} onPress={() => setOpen(true)} style={[styles.photo, !!value && { borderStyle: 'solid', borderColor: colors.green }]}>
        <Icon name={value ? 'checkmark-circle' : 'camera-outline'} size={24} color={colors.green} />
        <View style={{ flex: 1 }}>
          <Txt style={strong}>{label}</Txt>
          <Txt kind="small">{upload.isPending ? 'Uploading…' : value ? 'Added. Tap to replace.' : hint ?? 'Tap to add a clear photo'}</Txt>
        </View>
      </Pressable>
      {denied ? <Notice tone="bad">Ride2Geda has no camera access. Allow it in your phone settings, or choose an existing photo.</Notice> : null}
      <Problem of={upload.error} />
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <Button title="Take a photo" icon="camera-outline" onPress={() => void pick('camera')} />
        <Button title="Choose from phone" icon="image-outline" kind="plain" onPress={() => void pick('library')} />
      </Sheet>
    </View>
  );
}

export const Radio = ({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={{ minHeight: 44, justifyContent: 'center' }}>
    <Row><Icon name={on ? 'radio-button-on' : 'radio-button-off'} color={colors.green} /><Txt style={{ flex: 1 }}>{label}</Txt></Row>
  </Pressable>
);

/** Asks for a reason, then for the go-ahead. */
export function ReasonSheet({ open, onClose, title, body, reasons, confirm, busy, error, onConfirm, children }: {
  open: boolean; onClose: () => void; title: string; body?: string; reasons: string[]; confirm: string; busy: boolean; error: unknown; onConfirm: (reason: string) => void; children?: ReactNode;
}) {
  const [reason, setReason] = useState<string | null>(null);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: space.sm }}>
        {body ? <Txt>{body}</Txt> : null}
        {children}
        {reasons.map((r) => <Radio key={r} on={r === reason} label={r} onPress={() => setReason(r)} />)}
      </ScrollView>
      <Problem of={error} />
      <Button title={confirm} kind="danger" disabled={!reason} busy={busy} onPress={() => reason && onConfirm(reason)} />
    </Sheet>
  );
}

/** Visible only in builds without a server: stands in for the other person, the bank or a reviewer. */
export function DemoControl({ title, hint, run }: { title: string; hint: string; run: (d: NonNullable<typeof demo>) => Promise<unknown> }) {
  const go = useAction(() => run(demo!));
  if (!demo) return null;
  return (
    <View style={styles.demo}>
      <Txt kind="small">Demo: {hint}</Txt>
      <Button title={title} kind="plain" busy={go.isPending} onPress={() => go.mutate()} />
    </View>
  );
}

/** Keeps a list or record fresh while it is on screen, in case a live event is missed. */
export const live = (ms = 15000) => ({ refetchInterval: demo ? 2000 : ms });

export function useBooking(id: string) {
  return useQuery({ queryKey: ['booking', id], queryFn: () => api.booking(id), ...live() });
}

const styles = StyleSheet.create({
  initial: { backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  day: { minHeight: 44, paddingHorizontal: space.md, justifyContent: 'center', borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.field },
  dayOn: { backgroundColor: colors.green, borderColor: colors.green },
  photo: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, padding: space.md, borderRadius: radius.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.muted, backgroundColor: colors.field },
  demo: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.muted, borderRadius: radius.sm, padding: space.md, gap: space.sm },
});
