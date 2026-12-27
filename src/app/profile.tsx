import { useState } from 'react';
import type { Me } from '@/api/contract';
import { isEmail, normalisePhone } from '@/lib/validate';
import { api, useMe } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Field, Loading, LoadFailed, Notice, Row, Screen, Txt } from '@/ui/kit';
import { Avatar, PhotoField, Problem } from '@/ui/parts';

export default function Profile() {
  const me = useMe();
  if (me.isPending) return <Loading />;
  if (me.isError) return <LoadFailed error={me.error} retry={() => void me.refetch()} />;
  return <Form me={me.data} />;
}

function Form({ me }: { me: Me }) {
  const [email, setEmail] = useState(me.email ?? '');
  const [name, setName] = useState(me.emergencyContact?.name ?? '');
  const [phone, setPhone] = useState(me.emergencyContact?.phone ?? '');
  const photo = useAction((photoFileId: string) => api.updateMe({ photoFileId }));
  const contactOk = (!name.trim() && !phone.trim()) || (!!name.trim() && !!normalisePhone(phone));
  const emailOk = !email.trim() || isEmail(email);
  const save = useAction(() => api.updateMe({ email: email.trim() || null, emergencyContact: name.trim() ? { name: name.trim(), phone: normalisePhone(phone)! } : null }));
  return (
    <Screen edges={['bottom']}>
      <Row style={{ gap: 12 }}>
        <Avatar fileId={me.photoFileId} name={me.legalName} size={64} />
        <Txt kind="small" style={{ flex: 1 }}>{me.legalName}{'\n'}{me.phone}{'\n'}Other people see only your first name and last initial.</Txt>
      </Row>
      <PhotoField label="Profile photo" purpose="profile_photo" value={me.photoFileId} onChange={(id) => photo.mutate(id)} hint="Helps your driver or passengers recognise you" />
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={emailOk ? null : 'Check this email address.'} />
      <Txt kind="heading">Emergency contact</Txt>
      <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
      <Field label="Phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={contactOk ? null : 'Enter a name and a Nigerian mobile number.'} />
      <Problem of={photo.error ?? save.error} />
      {save.isSuccess ? <Notice title="Saved" /> : null}
      <Button title="Save" busy={save.isPending} disabled={!contactOk || !emailOk} onPress={() => save.mutate()} />
    </Screen>
  );
}
