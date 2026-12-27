import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { timeLabel } from '@/lib/format';
import { api } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Empty, Field, Loading, LoadFailed, Notice, Row, Txt } from '@/ui/kit';
import { live, Problem, useBooking } from '@/ui/parts';
import { colors } from '@/ui/theme';

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const booking = useBooking(id);
  const q = useQuery({ queryKey: [`messages-${id}`], queryFn: () => api.messages(id), ...live(8000) });
  const [text, setText] = useState('');
  const send = useAction((body: string) => api.sendMessage(id, body), () => setText(''));
  if (q.isPending || booking.isPending) return <Loading />;
  if (q.isError || booking.isError) return <LoadFailed error={q.error ?? booking.error} retry={() => { void q.refetch(); void booking.refetch(); }} />;
  const me = booking.data.myRole;
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
        {q.data.items.length === 0 ? <View style={{ flex: 1 }}><Empty icon="chatbubbles-outline" title="No messages yet" body="Agree on where to meet. Never send payment details here." /></View> : (
          <FlatList inverted data={q.data.items} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 16, gap: 8 }} renderItem={({ item: m }) => (
            <View style={{ alignSelf: m.by === me ? 'flex-end' : 'flex-start', maxWidth: '82%', padding: 12, borderRadius: 14, backgroundColor: m.by === me ? colors.greenSoft : colors.card }}>
              <Txt>{m.body}</Txt><Txt kind="small">{timeLabel(m.createdAt)}</Txt>
            </View>
          )} />
        )}
        <View style={{ padding: 16, gap: 8, backgroundColor: colors.card, borderTopWidth: 1, borderColor: colors.line }}>
          <Problem of={send.error} />
          {booking.data.can.message ? (
            <Row style={{ alignItems: 'flex-end' }}>
              <Field label="Message" value={text} onChangeText={setText} maxLength={1000} />
              <Button title="Send" busy={send.isPending} disabled={!text.trim()} onPress={() => send.mutate(text.trim())} />
            </Row>
          ) : <Notice tone="plain">Messages are closed for this booking.</Notice>}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
