import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { CreateTicketRequest, TicketStatus } from '@/api/contract';
import { dateTimeLabel } from '@/lib/format';
import { api } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Card, Chip, Empty, Field, Loading, LoadFailed, Row, Screen, Select, Sheet, strong, Txt } from '@/ui/kit';
import { Problem } from '@/ui/parts';

const LOOK: Record<TicketStatus, { label: string; tone: 'good' | 'wait' | 'plain' }> = {
  open: { label: 'Received', tone: 'wait' }, in_review: { label: 'Being looked at', tone: 'wait' }, resolved: { label: 'Resolved', tone: 'good' }, closed: { label: 'Closed', tone: 'plain' },
};
const KINDS = [{ value: 'payment', label: 'A payment or refund' }, { value: 'complaint', label: 'A complaint' }, { value: 'incident', label: 'A safety incident' }, { value: 'other', label: 'Something else' }];

export default function Support() {
  const q = useQuery({ queryKey: ['tickets'], queryFn: api.tickets });
  const [writing, setWriting] = useState(false);
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadFailed error={q.error} retry={() => void q.refetch()} />;
  return (
    <Screen edges={['bottom']} onRefresh={() => void q.refetch()}>
      <Txt kind="small">For a problem on a trip, open that booking and choose Report a problem.</Txt>
      <Button title="Write to support" onPress={() => setWriting(true)} />
      {q.data.items.length === 0 ? <Empty icon="chatbox-ellipses-outline" title="No reports yet" /> : null}
      {q.data.items.map((t) => (
        <Card key={t.id}>
          <Row style={{ alignItems: 'flex-start' }}><Txt style={[strong, { flex: 1 }]}>{t.subject}</Txt><Chip {...LOOK[t.status]} /></Row>
          <Txt kind="small">{t.reference} · {dateTimeLabel(t.createdAt)}</Txt>
          {t.description ? <Txt numberOfLines={3}>{t.description}</Txt> : null}
          {t.resolution ? <Txt style={strong}>{t.resolution}</Txt> : null}
        </Card>
      ))}
      {writing ? <Write onClose={() => setWriting(false)} /> : null}
    </Screen>
  );
}

function Write({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ category: 'other', subject: '', description: '' });
  const send = useAction(() => api.createTicket({ category: f.category as CreateTicketRequest['category'], subject: f.subject.trim(), description: f.description.trim() }), onClose);
  return (
    <Sheet open onClose={onClose} title="Write to support">
      <Select label="About" value={f.category} options={KINDS} onChange={(category) => setF({ ...f, category })} />
      <Field label="Subject" value={f.subject} onChangeText={(subject) => setF({ ...f, subject })} maxLength={120} />
      <Field label="Message" value={f.description} onChangeText={(description) => setF({ ...f, description })} multiline maxLength={2000} />
      <Problem of={send.error} />
      <Button title="Send" disabled={f.subject.trim().length < 3 || f.description.trim().length < 10} busy={send.isPending} onPress={() => send.mutate()} />
    </Sheet>
  );
}
