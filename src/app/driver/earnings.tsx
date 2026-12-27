import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { naira } from '@/lib/format';
import { settlementLook } from '@/lib/status';
import { api } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Card, Chip, Empty, Field, Line, Loading, LoadFailed, Row, Screen, Select, Sheet, strong, Txt } from '@/ui/kit';
import { Problem } from '@/ui/parts';

export default function Earnings() {
  const q = useQuery({ queryKey: ['earnings'], queryFn: api.earnings });
  const bank = useQuery({ queryKey: ['bank'], queryFn: api.bankAccount });
  const [editing, setEditing] = useState(false);
  if (q.isPending || bank.isPending) return <Loading />;
  if (q.isError || bank.isError) return <LoadFailed error={q.error ?? bank.error} retry={() => { void q.refetch(); void bank.refetch(); }} />;
  const e = q.data;
  return (
    <Screen edges={['bottom']} onRefresh={() => void q.refetch()}>
      <Card>
        <Line strong label="Ready to pay out" value={naira(e.readyKobo)} />
        <Line label="After the journey" value={naira(e.pendingKobo)} />
        {e.onHoldKobo ? <Line label="On hold" value={naira(e.onHoldKobo)} /> : null}
        <Line label="Paid to you" value={naira(e.paidKobo)} />
      </Card>
      <Card>
        <Txt kind="heading">Bank account</Txt>
        {bank.data ? <><Txt style={strong}>{bank.data.accountName}</Txt><Txt kind="small">{bank.data.bankName} · {bank.data.accountNumberMasked}</Txt></> : <Txt kind="small">Add the account your earnings should go to.</Txt>}
        <Button title={bank.data ? 'Change account' : 'Add account'} kind="plain" onPress={() => setEditing(true)} />
      </Card>
      <Txt kind="heading">Bookings</Txt>
      {e.settlements.items.length === 0 ? <Empty icon="cash-outline" title="Nothing yet" body="Paid bookings on your trips show here." /> : null}
      {e.settlements.items.map((s) => (
        <Card key={s.id}>
          <Row><View style={{ flex: 1 }}><Txt style={strong}>{naira(s.amountKobo)}</Txt><Txt kind="small">{s.bookingReference}</Txt></View><Chip {...settlementLook[s.status]} /></Row>
          {s.note ? <Txt kind="small">{s.note}</Txt> : null}
        </Card>
      ))}
      {editing ? <BankSheet onClose={() => setEditing(false)} /> : null}
    </Screen>
  );
}

function BankSheet({ onClose }: { onClose: () => void }) {
  const banks = useQuery({ queryKey: ['banks'], queryFn: api.banks, staleTime: Infinity });
  const [bankCode, setBankCode] = useState<string | null>(null);
  const [number, setNumber] = useState('');
  const save = useAction(() => api.setBankAccount({ bankCode: bankCode!, accountNumber: number }), onClose);
  return (
    <Sheet open onClose={onClose} title="Bank account">
      <Select search label="Bank" value={bankCode} options={(banks.data ?? []).map((b) => ({ value: b.code, label: b.name }))} onChange={setBankCode} />
      <Field label="Account number" value={number} onChangeText={(v) => setNumber(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={10} hint="10 digits. We ask your bank for the account name." />
      <Problem of={banks.error ?? save.error} />
      <Button title="Save account" disabled={!bankCode || number.length !== 10} busy={save.isPending} onPress={() => save.mutate()} />
    </Sheet>
  );
}
