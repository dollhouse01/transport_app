import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppError } from '@/api/client';
import type { LivenessCheck } from '@/api/contract';
import { failureText, STEPS } from '@/lib/liveness';
import { api } from '@/state/session';
import { useAction } from '@/state/useAction';
import { discardPhoto, FaceCamera } from './FaceCamera';
import { Button, Checkbox, Icon, Notice, Row, strong, Txt } from './kit';
import { Problem } from './parts';
import { colors, radius, space } from './theme';

const TEST = "This is a test check. No company is checking faces yet, so the result doesn't show that anyone is real.";

/** The selfie for an identity check. It comes from a guided check in front of the camera, never from the phone's gallery. */
export function FaceCheckField({ value, onChange }: { value: string | null; onChange: (selfieFileId: string) => void }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<LivenessCheck | null>(null);
  const done = value ? result : null;
  return (
    <View style={{ gap: space.xs }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Face check: ${value ? 'done, tap to do it again' : 'start'}`} onPress={() => setOpen(true)} style={[styles.field, !!value && { borderStyle: 'solid', borderColor: colors.green }]}>
        <Icon name={value ? 'checkmark-circle' : 'happy-outline'} size={24} color={colors.green} />
        <View style={{ flex: 1 }}>
          <Txt style={strong}>Face check</Txt>
          <Txt kind="small">{value ? 'Done. Tap to do it again.' : 'A few quick movements in front of the camera'}</Txt>
        </View>
      </Pressable>
      {done?.test ? <Notice tone="wait">{TEST}</Notice> : null}
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        {open ? <FaceCheck close={() => setOpen(false)} onDone={(c) => { setResult(c); onChange(c.selfieFileId!); }} /> : null}
      </Modal>
    </View>
  );
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sending the same photos again is safe: the server answers with its first result. */
async function send(check: LivenessCheck, photos: string[]) {
  let c = await api.sendLiveness(check.id, photos.map((uri, i) => ({ uri, name: `${i + 1}.jpg`, mimeType: 'image/jpeg' })));
  for (let i = 0; c.status === 'checking' && i < 30; i++) {
    await pause(2000);
    c = await api.liveness(check.id);
  }
  if (c.status === 'checking') throw new AppError('NETWORK', 'The check is taking longer than usual. Try again in a moment.');
  return c;
}

function FaceCheck({ close, onDone }: { close: () => void; onDone: (passed: LivenessCheck) => void }) {
  const [consent, setConsent] = useState(false);
  const [asked, setAsked] = useState(false);
  const [check, setCheck] = useState<LivenessCheck | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const kept = useRef<string[]>([]);
  const discard = () => { kept.current.forEach(discardPhoto); kept.current = []; };
  useEffect(() => () => { kept.current.forEach(discardPhoto); }, []);

  const sending = useAction(async (all: string[]) => {
    try {
      const c = await send(check!, all);
      discard();
      return c;
    } catch (e) {
      // Without an answer the photos are still needed to ask again.
      if (!(e instanceof AppError) || !['NETWORK', 'INTERNAL'].includes(e.code)) discard();
      throw e;
    }
  }, (c) => { if (c.selfieFileId) onDone(c); });
  const start = useAction(() => api.startLiveness(), (c) => { discard(); setPhotos([]); sending.reset(); setCheck(c); });

  const step = check && photos.length < check.steps.length ? check.steps[photos.length] : null;
  useEffect(() => { if (step) AccessibilityInfo.announceForAccessibility(`${STEPS[step].title}. ${STEPS[step].detail}`); }, [step]);

  const onPhoto = (uri: string) => {
    const all = [...photos, uri];
    kept.current = all;
    setPhotos(all);
    if (all.length === check!.steps.length) sending.mutate(all);
  };

  const result = sending.data;
  const lost = sending.error instanceof AppError && ['NETWORK', 'INTERNAL'].includes(sending.error.code);
  const again = <Button title="Start again" busy={start.isPending} onPress={() => start.mutate()} />;
  const test = check?.test ? <Notice tone="wait">{TEST}</Notice> : null;

  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <Row style={{ padding: space.lg }}>
        <Txt kind="heading" style={{ flex: 1 }}>Face check</Txt>
        {sending.isPending ? null : <Pressable accessibilityRole="button" accessibilityLabel="Close face check" hitSlop={12} onPress={close}><Icon name="close" size={24} /></Pressable>}
      </Row>
      <ScrollView contentContainerStyle={styles.body}>
        {!check ? (
          <>
            <Txt kind="title">Show us it&apos;s really you</Txt>
            <Txt>The front camera opens and asks you to make a few movements, such as turning your head or smiling. It takes a photo of each one by itself. It takes about a minute.</Txt>
            <View style={{ gap: space.sm }}>
              {['Find a bright place, with the light on your face', 'Take off your cap, mask or sunglasses', 'Make sure nobody else is in view'].map((t) => <Row key={t}><Icon name="checkmark" color={colors.green} /><Txt style={{ flex: 1 }}>{t}</Txt></Row>)}
            </View>
            <Checkbox checked={consent} onChange={setConsent} error={asked && !consent ? 'We need your agreement to do this check.' : null}>I agree to InterRide taking photos of my face, having them checked by a verification company, and comparing them with my ID.</Checkbox>
            <Txt kind="small">The photos are deleted from this phone once sent. InterRide deletes them after 30 days, except the selfie, which stays with your verification.</Txt>
            <Problem of={start.error} />
            <Button title="Start face check" icon="camera-outline" busy={start.isPending} onPress={() => { setAsked(true); if (consent) start.mutate(); }} />
          </>
        ) : step ? (
          <>
            <View accessible accessibilityLabel={`Step ${photos.length + 1} of ${check.steps.length}`} style={{ flexDirection: 'row', gap: space.xs }}>
              {check.steps.map((s, i) => <View key={s} style={[styles.bar, i < photos.length && { backgroundColor: colors.green }, i === photos.length && { backgroundColor: colors.yellow }]} />)}
            </View>
            <View style={{ alignItems: 'center' }}>
              <Txt kind="title" style={{ textAlign: 'center' }}>{STEPS[step].title}</Txt>
              <Txt style={{ textAlign: 'center', color: colors.muted }}>{STEPS[step].detail}</Txt>
            </View>
            <FaceCamera step={step} onPhoto={onPhoto} />
            {test}
          </>
        ) : result?.selfieFileId ? (
          <>
            <Outcome icon="checkmark-circle" color={colors.green} title={result.status === 'passed' ? (result.test ? 'Test check finished' : 'Face check passed') : 'Photos sent'} />
            {result.status === 'unavailable' ? <Txt style={styles.centre}>The automatic check gave no answer. You can go on, and our team will look at your photos.</Txt> : null}
            {test}
            <Button title="Continue" onPress={close} />
          </>
        ) : result ? (
          <>
            <Outcome icon="alert-circle" color={colors.red} title="That didn't work" />
            <Txt style={styles.centre}>{failureText(result)}</Txt>
            {result.triesLeft > 0 ? <Txt kind="small" style={styles.centre}>{result.triesLeft} {result.triesLeft === 1 ? 'try' : 'tries'} left today</Txt> : <Notice tone="bad">You have used all your tries for now. Try again in 24 hours, or contact support.</Notice>}
            {test}
            <Problem of={start.error} />
            {result.triesLeft > 0 ? again : null}
          </>
        ) : sending.error ? (
          <>
            <Outcome icon="cloud-offline-outline" color={colors.muted} title="Your photos didn't go through" />
            <Problem of={sending.error} />
            {lost ? <Button title="Send again" onPress={() => sending.mutate(photos)} /> : again}
            <Problem of={start.error} />
          </>
        ) : (
          <View accessibilityLiveRegion="polite" style={{ paddingVertical: 48, gap: space.md, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={colors.green} />
            <Txt>Checking your photos…</Txt>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const Outcome = ({ icon, color, title }: { icon: 'checkmark-circle' | 'alert-circle' | 'cloud-offline-outline'; color: string; title: string }) => (
  <View style={{ alignItems: 'center', gap: space.sm, paddingTop: space.xl }}><Icon name={icon} size={64} color={color} /><Txt kind="title" style={{ textAlign: 'center' }}>{title}</Txt></View>
);

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, padding: space.md, borderRadius: radius.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.muted, backgroundColor: colors.field },
  page: { flex: 1, backgroundColor: colors.card },
  body: { paddingHorizontal: space.lg, paddingBottom: space.xl, gap: space.lg, width: '100%', maxWidth: 560, alignSelf: 'center' },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.line },
  centre: { textAlign: 'center' },
});
