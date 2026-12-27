import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { WalletEntryType } from '@/api/contract';
import { DEMO_PROMO } from '@/api/demo';
import { dateTimeLabel, dayLabel, naira, parseNaira, watInstant } from '@/lib/format';
import { openCheckout } from '@/state/checkout';
import { api, demo, useConfig } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Card, Empty, Field, Line, Loading, LoadFailed, Notice, Row, Screen, Sheet, strong, Txt } from '@/ui/kit';
import { live, Problem } from '@/ui/parts';
import { colors, font } from '@/ui/theme';

const ENTRY: Record<WalletEntryType, string> = {
  top_up: 'Money added', refund: 'Refund', goodwill_credit: 'Credit from Ride2Geda', promo_credit: 'Promotion code', credit_expired: 'Credit expired',
  booking_payment: 'Paid for a booking', booking_released: 'Returned from an unpaid booking', adjustment: 'Correction by Ride2Geda',
};

export default function Wallet() {
  const router = useRouter();
  const config = useConfig();
  const q = useQuery({ queryKey: ['wallet'], queryFn: api.wallet, ...live(60000) });
  const [open, setOpen] = useState<'code' | 'top-up' | null>(null);
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadFailed error={q.error} retry={() => void q.refetch()} />;
  const w = q.data;
  const close = () => setOpen(null);
  return (
    <Screen edges={['bottom']} onRefresh={() => void q.refetch()}>
      <Card style={{ backgroundColor: colors.greenSoft }}>
        <Txt kind="label">To spend on trips</Txt>
        <Txt style={{ ...font.heavy, fontSize: 34, lineHeight: 42, color: colors.green }}>{naira(w.balanceKobo + w.creditKobo)}</Txt>
        <Line label="Your money" value={naira(w.balanceKobo)} />
        <Line label="Free credit" value={naira(w.creditKobo)} />
      </Card>
      {w.status === 'frozen' ? <Notice tone="bad" title="Your wallet is on hold">You can&apos;t spend from it for now. Write to support to find out why.</Notice> : null}
      <Row>
        {config.data?.walletTopUpsEnabled && w.status === 'active' ? <Button title="Add money" style={{ flex: 1 }} onPress={() => setOpen('top-up')} /> : null}
        <Button title="Enter a code" kind="plain" style={{ flex: 1 }} onPress={() => setOpen('code')} />
      </Row>
      <Txt kind="small">Free credit is spent first. Wallet money pays for trips and can&apos;t be withdrawn.</Txt>

      <Txt kind="heading">History</Txt>
      {w.entries.items.length === 0 ? <Empty icon="wallet-outline" title="Nothing yet" body="Refunds, credit and payments show here." /> : null}
      {w.entries.items.map((e) => (
        <Card key={e.id} onPress={e.bookingId ? () => router.push({ pathname: '/booking/[id]', params: { id: e.bookingId! } }) : undefined} label={`${ENTRY[e.type]}, ${naira(e.amountKobo)}`}>
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Txt style={strong}>{ENTRY[e.type]}</Txt>
              <Txt kind="small">{dateTimeLabel(e.createdAt)}{e.bucket === 'credit' ? ' · free credit' : ''}</Txt>
              {e.note ? <Txt kind="small">{e.note}</Txt> : null}
              {e.expiresOn ? <Txt kind="small">Use it by {dayLabel(watInstant(e.expiresOn, '12:00'))}</Txt> : null}
            </View>
            <Txt style={[strong, e.amountKobo > 0 && { color: colors.green }]}>{e.amountKobo > 0 ? '+' : ''}{naira(e.amountKobo)}</Txt>
          </Row>
        </Card>
      ))}
      {open === 'code' ? <CodeSheet onClose={close} /> : null}
      {open === 'top-up' ? <TopUpSheet roomKobo={w.limitKobo - w.balanceKobo} onClose={close} /> : null}
    </Screen>
  );
}

function CodeSheet({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState('');
  const redeem = useAction(() => api.redeem(code.trim().toUpperCase()), onClose);
  return (
    <Sheet open onClose={onClose} title="Enter a promotion code">
      <Field label="Code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} maxLength={20} hint={demo ? `Demo: try ${DEMO_PROMO}` : undefined} />
      <Problem of={redeem.error} />
      <Button title="Use code" disabled={code.trim().length < 4} busy={redeem.isPending} onPress={() => redeem.mutate()} />
    </Sheet>
  );
}

function TopUpSheet({ roomKobo, onClose }: { roomKobo: number; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const kobo = parseNaira(text);
  const tooMuch = kobo !== null && kobo > roomKobo;
  const go = useAction(async () => {
    const { topUp, checkoutUrl } = await api.startTopUp(kobo!);
    onClose();
    await openCheckout(router, topUp.reference, checkoutUrl);
  });
  return (
    <Sheet open onClose={onClose} title="Add money">
      <Field label="Amount (₦)" value={text} onChangeText={setText} keyboardType="number-pad" error={tooMuch ? `You can add up to ${naira(Math.max(0, roomKobo))} now.` : null} hint="You pay by card or transfer on the next page." />
      <Problem of={go.error} />
      <Button title="Continue to payment" disabled={!kobo || tooMuch} busy={go.isPending} onPress={() => go.mutate()} />
    </Sheet>
  );
}
