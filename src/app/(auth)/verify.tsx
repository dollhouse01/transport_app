import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { countdown } from '@/lib/format';
import { api, useSession } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Field, Notice, Screen, Txt } from '@/ui/kit';
import { Problem, useTimeLeft } from '@/ui/parts';

export default function Verify() {
  const p = useLocalSearchParams<{ phone: string; resendAfter?: string; devCode?: string }>();
  const { signIn } = useSession();
  const [code, setCode] = useState('');
  const [resendAfter, setResendAfter] = useState(p.resendAfter ?? null);
  const [devCode, setDevCode] = useState(p.devCode);
  const wait = useTimeLeft(resendAfter);
  const check = useAction(() => api.verifyOtp({ phone: p.phone, code }), signIn);
  const resend = useAction(() => api.resendOtp(p.phone), (s) => { setResendAfter(s.resendAfter); setDevCode(s.devCode); });
  return (
    <Screen edges={['bottom']}>
      <Txt>We sent a code by SMS to {p.phone}.</Txt>
      {devCode ? <Notice tone="wait">Test version, no SMS is sent. Your code is {devCode}.</Notice> : null}
      <Field label="Code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} autoComplete="sms-otp" textContentType="oneTimeCode" autoFocus style={{ fontSize: 24, letterSpacing: 8 }} />
      <Problem of={check.error ?? resend.error} />
      <Button title="Verify" busy={check.isPending} disabled={code.length < 4} onPress={() => check.mutate()} />
      <Button kind="link" title={wait > 0 ? `Send again in ${countdown(wait)}` : 'Send a new code'} disabled={wait > 0} busy={resend.isPending} onPress={() => resend.mutate()} />
    </Screen>
  );
}
