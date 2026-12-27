import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { demo } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Notice, Screen } from '@/ui/kit';

/** Stands in for the payment gateway's page in builds without a server. */
export default function DemoCheckout() {
  const { reference } = useLocalSearchParams<{ reference: string }>();
  const router = useRouter();
  const settle = useAction((ok: boolean) => demo!.demoSettlePayment(reference, ok), () => router.replace({ pathname: '/payment', params: { reference } }));
  if (!demo) return <Redirect href="/" />;
  return (
    <Screen edges={['bottom']}>
      <Notice tone="wait" title="No real payment">In the live app, Paystack&apos;s secure page opens here. Choose what should happen.</Notice>
      <Button title="Payment succeeds" busy={settle.isPending} onPress={() => settle.mutate(true)} />
      <Button title="Payment fails" kind="plain" disabled={settle.isPending} onPress={() => settle.mutate(false)} />
    </Screen>
  );
}
