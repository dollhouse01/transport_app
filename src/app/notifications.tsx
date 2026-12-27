import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import type { Notification } from '@/api/contract';
import { agoLabel } from '@/lib/format';
import { linkFor } from '@/lib/links';
import { api, queryClient, useSession } from '@/state/session';
import { Card, Empty, Loading, LoadFailed, Row, Screen, strong, Txt } from '@/ui/kit';
import { colors } from '@/ui/theme';

export default function Notifications() {
  const router = useRouter();
  const { setRole } = useSession();
  const q = useQuery({ queryKey: ['notifications'], queryFn: api.notifications });
  // Read on leaving, so that new ones stay marked while the list is open.
  useEffect(() => () => { api.markNotificationsRead().then(() => queryClient.invalidateQueries({ queryKey: ['notifications'] }), () => {}); }, []);
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadFailed error={q.error} retry={() => void q.refetch()} />;
  const open = (n: Notification) => {
    const to = linkFor(n);
    if (!to) return;
    if (to.role) setRole(to.role);
    router.push(to.href);
  };
  return (
    <Screen edges={['bottom']} onRefresh={() => void q.refetch()}>
      {q.data.items.length === 0 ? <Empty icon="notifications-outline" title="Nothing new" body="Offers, bookings and trip updates show here." /> : null}
      {q.data.items.map((n) => (
        <Card key={n.id} accent={!n.readAt} onPress={linkFor(n) ? () => open(n) : undefined} label={n.title}>
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><Txt style={strong}>{n.title}</Txt><Txt style={{ fontSize: 15, color: colors.muted }}>{n.body}</Txt></View>
            <Txt kind="small">{agoLabel(n.createdAt)}</Txt>
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
