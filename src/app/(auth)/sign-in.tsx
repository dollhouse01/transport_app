import { useRouter } from 'expo-router';
import { useState } from 'react';
import { AppError } from '@/api/client';
import { normalisePhone } from '@/lib/validate';
import { api, useSession } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Field, Screen } from '@/ui/kit';
import { Problem } from '@/ui/parts';

export default function SignIn() {
  const router = useRouter();
  const { signIn } = useSession();
  const [who, setWho] = useState('');
  const [password, setPassword] = useState('');
  const go = useAction(async () => {
    const identifier = normalisePhone(who) ?? who.trim();
    try {
      signIn(await api.login({ identifier, password }));
    } catch (e) {
      // Signed up but never entered the code: send a new one and carry on from there.
      const phone = normalisePhone(who);
      if (!(e instanceof AppError && e.code === 'PHONE_NOT_VERIFIED' && phone)) throw e;
      const sent = await api.resendOtp(phone);
      router.push({ pathname: '/verify', params: { phone, resendAfter: sent.resendAfter, devCode: sent.devCode } });
    }
  });
  return (
    <Screen edges={['bottom']}>
      <Field label="Phone number or email" value={who} onChangeText={setWho} autoCapitalize="none" autoComplete="username" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" />
      <Problem of={go.error} />
      <Button title="Sign in" busy={go.isPending} disabled={!who.trim() || !password} onPress={() => go.mutate()} />
      <Button title="Forgot your password?" kind="link" onPress={() => router.push('/reset')} />
    </Screen>
  );
}
