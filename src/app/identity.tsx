import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { CustomerKyc, IdentityType } from '@/api/contract';
import { dateTimeLabel, watDate } from '@/lib/format';
import { IDENTITY_TYPES, identityNumberError } from '@/lib/identity';
import { verificationLook } from '@/lib/status';
import { parseDate } from '@/lib/validate';
import { api, useMe } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Card, Checkbox, Chip, Field, Line, Loading, LoadFailed, Notice, Row, Screen, Select, Txt } from '@/ui/kit';
import { DemoControl, live, PhotoField, Problem } from '@/ui/parts';

/** A passenger's identity check. Drivers are checked with their driver verification instead. */
export default function Identity() {
  const me = useMe();
  const kyc = useQuery({ queryKey: ['kyc'], queryFn: api.kyc, ...live(60000) });
  if (me.isPending || kyc.isPending) return <Loading />;
  if (me.isError || kyc.isError) return <LoadFailed error={me.error ?? kyc.error} retry={() => { void me.refetch(); void kyc.refetch(); }} />;
  if (me.data.driverStatus === 'approved') return <Screen edges={['bottom']}><Notice title="Your identity is confirmed">We checked it when you became a driver.</Notice></Screen>;
  const k = kyc.data;
  if (['not_submitted', 'needs_update', 'rejected', 'expired'].includes(k.status)) return <Form name={me.data.legalName} kyc={k} />;
  return (
    <Screen edges={['bottom']} onRefresh={() => void kyc.refetch()}>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><Txt kind="heading">Your identity</Txt><Chip {...verificationLook[k.status]} /></Row>
        <Line label="Name" value={me.data.legalName} />
        <Line label={IDENTITY_TYPES.find((t) => t.value === k.identityType)?.label ?? 'ID'} value={k.identityNumberMasked ?? ''} />
        {k.submittedAt ? <Line label="Sent" value={dateTimeLabel(k.submittedAt)} /> : null}
      </Card>
      {k.reason ? <Notice tone="bad" title="What our team said">{k.reason}</Notice> : null}
      {k.status === 'pending' ? (
        <>
          <Notice tone="wait" title="We are checking your details">You&apos;ll get a notification when there is a decision.</Notice>
          <DemoControl title="Approve my identity" hint="play InterRide's reviewer." run={(d) => d.demoApproveKyc()} />
        </>
      ) : null}
    </Screen>
  );
}

function Form({ name, kyc }: { name: string; kyc: CustomerKyc }) {
  const [f, setF] = useState({ dob: '', idType: 'nin' as IdentityType, idNumber: '', address: kyc.address ?? '' });
  const [photos, setPhotos] = useState<{ id?: string; selfie?: string }>({});
  const [consent, setConsent] = useState(false);
  const [checked, setChecked] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const dob = parseDate(f.dob);
  const errors = {
    dob: !dob ? 'Enter the date as DD/MM/YYYY.' : dob >= watDate() ? 'Check the year.' : null,
    idNumber: identityNumberError(f.idType, f.idNumber),
    address: f.address.trim().length >= 5 ? null : 'Enter your home address.',
  };
  const show = (k: keyof typeof errors) => (checked ? errors[k] : null);
  const send = useAction(() => api.submitKyc({
    dateOfBirth: dob!, identityType: f.idType, identityNumber: f.idNumber.trim(), identityFileId: photos.id!, selfieFileId: photos.selfie!,
    address: f.address.trim(), identityCheckConsent: true,
  }));
  const complete = photos.id && photos.selfie;
  const submit = () => { setChecked(true); if (complete && consent && Object.values(errors).every((e) => !e)) send.mutate(); };

  return (
    <Screen edges={['bottom']}>
      {kyc.reason ? <Notice tone="bad" title="What our team said">{kyc.reason}</Notice> : null}
      <Txt>Confirming who you are helps keep every trip safe. The name on your ID must match {name}.</Txt>
      <Field label="Date of birth" value={f.dob} onChangeText={set('dob')} error={show('dob')} placeholder="DD/MM/YYYY" keyboardType="numbers-and-punctuation" />
      <Select label="ID type" value={f.idType} options={IDENTITY_TYPES} onChange={(v) => set('idType')(v)} />
      <Field label="ID number" value={f.idNumber} onChangeText={set('idNumber')} error={show('idNumber')} autoCapitalize="characters" keyboardType={f.idType === 'nin' ? 'number-pad' : 'default'} />
      <Field label="Home address" value={f.address} onChangeText={set('address')} error={show('address')} autoComplete="street-address" />
      <PhotoField label="Photo of your ID" purpose="identity" value={photos.id ?? null} onChange={(id) => setPhotos((p) => ({ ...p, id }))} />
      <PhotoField label="Selfie" purpose="selfie" hint="Your face, in good light, without a cap or sunglasses" value={photos.selfie ?? null} onChange={(selfie) => setPhotos((p) => ({ ...p, selfie }))} />
      <Checkbox checked={consent} onChange={setConsent} error={checked && !consent ? 'We need your agreement to do this check.' : null}>I agree to InterRide checking these details with the authority that issued my ID.</Checkbox>
      <Notice tone="plain">Only InterRide&apos;s reviewers see these. Drivers never see your documents.</Notice>
      {checked && !complete ? <Notice tone="bad">Add both photos.</Notice> : null}
      <Problem of={send.error} />
      <Button title="Send for review" busy={send.isPending} onPress={submit} />
    </Screen>
  );
}
