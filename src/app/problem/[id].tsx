import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import type { CreateTicketRequest } from '@/api/contract';
import { api } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Empty, Field, Loading, LoadFailed, Notice, Screen, Select } from '@/ui/kit';
import { PhotoField, Problem, useBooking } from '@/ui/parts';

type Kind = 'dispute' | CreateTicketRequest['category'];

export default function ReportProblem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const booking = useBooking(id);
  const [kind, setKind] = useState<Kind | null>(null);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const kinds: { value: Kind; label: string; detail?: string }[] = [
    ...(booking.data?.can.dispute ? [{ value: 'dispute' as const, label: "The journey didn't go as booked", detail: 'Holds the payment until our team decides' }] : []),
    { value: 'incident', label: 'Safety incident or accident' },
    { value: 'complaint', label: "Someone's behaviour" },
    { value: 'payment', label: 'A payment or refund' },
    { value: 'other', label: 'Something else, such as a delay' },
  ];
  const send = useAction(async () => {
    const files = photo ? [photo] : undefined;
    if (kind === 'dispute') await api.dispute(id, { description: text.trim(), evidenceFileIds: files });
    else await api.createTicket({ category: kind!, subject: kinds.find((k) => k.value === kind)!.label, description: text.trim(), bookingId: id, evidenceFileIds: files });
  });
  if (booking.isPending) return <Loading />;
  if (booking.isError) return <LoadFailed error={booking.error} retry={() => void booking.refetch()} />;
  if (send.isSuccess) {
    return <Screen edges={['bottom']}><Empty icon="checkmark-circle" title="Report received" body="Our team will look into it. You can follow it under Account, Help and reports." action={<Button title="Done" onPress={() => router.back()} />} /></Screen>;
  }
  return (
    <Screen edges={['bottom']}>
      <Notice tone="wait">In danger? Call 112 first.</Notice>
      <Select label="What happened?" value={kind} options={kinds} onChange={(v) => setKind(v as Kind)} />
      <Field label="Tell us more" value={text} onChangeText={setText} multiline maxLength={2000} hint="Say what happened, where and when." />
      <PhotoField label="Photo (optional)" purpose="evidence" value={photo} onChange={setPhoto} />
      <Problem of={send.error} />
      <Button title="Send report" disabled={!kind || text.trim().length < 10} busy={send.isPending} onPress={() => send.mutate()} />
    </Screen>
  );
}
