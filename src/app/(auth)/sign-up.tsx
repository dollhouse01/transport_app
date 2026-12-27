import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';
import { isEmail, normalisePhone } from '@/lib/validate';
import { api, useConfig } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Field, Icon, Row, Screen, Txt } from '@/ui/kit';
import { Problem } from '@/ui/parts';
import { colors } from '@/ui/theme';

export default function SignUp() {
  const router = useRouter();
  const config = useConfig();
  const [f, setF] = useState({ legalName: '', phone: '', email: '', password: '' });
  const [agreed, setAgreed] = useState(false);
  const [checked, setChecked] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const errors = {
    legalName: f.legalName.trim().split(/\s+/).length < 2 ? 'Enter your first and last name.' : null,
    phone: normalisePhone(f.phone) ? null : 'Enter a Nigerian mobile number, such as 0803 123 4567.',
    email: !f.email.trim() || isEmail(f.email) ? null : 'Check this email address.',
    password: f.password.length >= 8 ? null : 'Use at least 8 characters.',
  };
  const show = (k: keyof typeof errors) => (checked ? errors[k] : null);

  const go = useAction(
    async () => {
      // The terms version goes on record with the consent, so it has to be the current one.
      const { termsVersion } = config.data ?? (await api.config());
      return api.register({
        legalName: f.legalName.trim(), phone: normalisePhone(f.phone)!, email: f.email.trim() || undefined, password: f.password, acceptedTermsVersion: termsVersion,
      });
    },
    (sent) => router.push({ pathname: '/verify', params: { phone: sent.phone, resendAfter: sent.resendAfter, devCode: sent.devCode } }),
  );
  const submit = () => {
    setChecked(true);
    if (agreed && Object.values(errors).every((e) => !e)) go.mutate();
  };

  return (
    <Screen edges={['bottom']}>
      <Field label="Full name" hint="As on your ID" value={f.legalName} onChangeText={set('legalName')} error={show('legalName')} autoComplete="name" autoCapitalize="words" />
      <Field label="Phone number" value={f.phone} onChangeText={set('phone')} error={show('phone')} keyboardType="phone-pad" autoComplete="tel" placeholder="0803 123 4567" />
      <Field label="Email (optional)" value={f.email} onChangeText={set('email')} error={show('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Field label="Password" hint="At least 8 characters" value={f.password} onChangeText={set('password')} error={show('password')} secureTextEntry autoComplete="new-password" autoCapitalize="none" />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed(!agreed)} style={{ minHeight: 48, justifyContent: 'center' }}>
        <Row>
          <Icon name={agreed ? 'checkbox' : 'square-outline'} size={24} color={colors.green} />
          <Txt style={{ flex: 1, fontSize: 14 }}>I accept the Terms of Service and Privacy Policy, and agree that InterRide uses my details to run my trips.</Txt>
        </Row>
      </Pressable>
      {checked && !agreed ? <Txt kind="small" style={{ color: colors.red }}>Accept the terms to continue.</Txt> : null}
      <Problem of={go.error} />
      <Button title="Continue" busy={go.isPending} onPress={submit} />
    </Screen>
  );
}
