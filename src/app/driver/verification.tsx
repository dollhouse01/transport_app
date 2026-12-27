import { useRouter } from 'expo-router';
import { useState } from 'react';
import type { IdentityType } from '@/api/contract';
import { watDate } from '@/lib/format';
import { parseDate } from '@/lib/validate';
import { api, useMe } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Field, Notice, Screen, Select, Txt } from '@/ui/kit';
import { PhotoField, Problem } from '@/ui/parts';

const IDS = [{ value: 'nin', label: 'NIN' }, { value: 'passport', label: 'International passport' }, { value: 'voters_card', label: "Voter's card" }];

export default function Verification() {
  const router = useRouter();
  const me = useMe();
  const [f, setF] = useState({ dob: '', idType: 'nin' as IdentityType, idNumber: '', licence: '', expiry: '' });
  const [photos, setPhotos] = useState<{ id?: string; licence?: string; selfie?: string }>({});
  const [checked, setChecked] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const dob = parseDate(f.dob);
  const expiry = parseDate(f.expiry);
  const adultBy = `${Number(watDate().slice(0, 4)) - 18}${watDate().slice(4)}`;
  const errors = {
    dob: !dob ? 'Enter the date as DD/MM/YYYY.' : dob > adultBy ? 'Drivers must be at least 18.' : null,
    idNumber: f.idType === 'nin' ? (/^\d{11}$/.test(f.idNumber.trim()) ? null : 'A NIN has 11 digits.') : f.idNumber.trim().length >= 6 ? null : 'Enter the number on your ID.',
    licence: f.licence.trim().length >= 8 ? null : "Enter the number on your driver's licence.",
    expiry: !expiry ? 'Enter the date as DD/MM/YYYY.' : expiry <= watDate() ? 'This licence has expired. Renew it before you apply.' : null,
  };
  const show = (k: keyof typeof errors) => (checked ? errors[k] : null);
  const send = useAction(() => api.submitDriverVerification({
    dateOfBirth: dob!, identityType: f.idType, identityNumber: f.idNumber.trim(), identityFileId: photos.id!, licenceNumber: f.licence.trim().toUpperCase(),
    licenceExpiresOn: expiry!, licenceFileId: photos.licence!, selfieFileId: photos.selfie!,
  }), () => router.back());
  const complete = photos.id && photos.licence && photos.selfie;
  const submit = () => { setChecked(true); if (complete && Object.values(errors).every((e) => !e)) send.mutate(); };

  return (
    <Screen edges={['bottom']}>
      <Txt>Applying as {me.data?.legalName}. The name must match your ID and licence.</Txt>
      <Field label="Date of birth" value={f.dob} onChangeText={set('dob')} error={show('dob')} placeholder="DD/MM/YYYY" keyboardType="numbers-and-punctuation" />
      <Select label="ID type" value={f.idType} options={IDS} onChange={(v) => set('idType')(v)} />
      <Field label="ID number" value={f.idNumber} onChangeText={set('idNumber')} error={show('idNumber')} autoCapitalize="characters" keyboardType={f.idType === 'nin' ? 'number-pad' : 'default'} />
      <PhotoField label="Photo of your ID" purpose="identity" value={photos.id ?? null} onChange={(id) => setPhotos((p) => ({ ...p, id }))} />
      <Field label="Driver's licence number" value={f.licence} onChangeText={set('licence')} error={show('licence')} autoCapitalize="characters" />
      <Field label="Licence expiry date" value={f.expiry} onChangeText={set('expiry')} error={show('expiry')} placeholder="DD/MM/YYYY" keyboardType="numbers-and-punctuation" />
      <PhotoField label="Photo of your licence" purpose="licence" value={photos.licence ?? null} onChange={(licence) => setPhotos((p) => ({ ...p, licence }))} />
      <PhotoField label="Selfie" purpose="selfie" hint="Your face, in good light, without a cap or sunglasses" value={photos.selfie ?? null} onChange={(selfie) => setPhotos((p) => ({ ...p, selfie }))} />
      <Notice tone="plain">Only InterRide&apos;s reviewers see these. Passengers see that you are verified, not your documents.</Notice>
      {checked && !complete ? <Notice tone="bad">Add all three photos.</Notice> : null}
      <Problem of={send.error} />
      <Button title="Send for review" busy={send.isPending} onPress={submit} />
    </Screen>
  );
}
