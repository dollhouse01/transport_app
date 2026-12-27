import { useState } from 'react';
import type { OtpSentResponse } from '@/api/contract';
import { normalisePhone } from '@/lib/validate';
import { api, useSession } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Field, Notice, Screen, Txt } from '@/ui/kit';
import { Problem } from '@/ui/parts';

export default function Reset() {
  const { signIn } = useSession();
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState<OtpSentResponse | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const send = useAction(() => api.forgotPassword(normalisePhone(phone)!), setSent);
  const save = useAction(() => api.resetPassword({ phone: normalisePhone(phone)!, code, newPassword: password }), signIn);

  if (!sent) {
    return (
      <Screen edges={['bottom']}>
        <Field label="Phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" hint="We'll text you a code." />
        <Problem of={send.error} />
        <Button title="Send code" busy={send.isPending} disabled={!normalisePhone(phone)} onPress={() => send.mutate()} />
      </Screen>
    );
  }
  return (
    <Screen edges={['bottom']}>
      <Txt>If {sent.phone} has an account, a code is on its way.</Txt>
      {sent.devCode ? <Notice tone="wait">Test version, no SMS is sent. Your code is {sent.devCode}.</Notice> : null}
      <Field label="Code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} autoComplete="sms-otp" />
      <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" hint="At least 8 characters. Your other devices will be signed out." />
      <Problem of={save.error} />
      <Button title="Save and sign in" busy={save.isPending} disabled={code.length < 4 || password.length < 8} onPress={() => save.mutate()} />
    </Screen>
  );
}
