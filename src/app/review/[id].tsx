import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';
import { api } from '@/state/session';
import { useAction } from '@/state/useAction';
import { Button, Field, Icon, Loading, LoadFailed, Row, Screen, Txt } from '@/ui/kit';
import { Problem, useBooking } from '@/ui/parts';
import { colors } from '@/ui/theme';

export default function Review() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const booking = useBooking(id);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const send = useAction(() => api.review(id, { rating, comment: comment.trim() || undefined }), () => router.back());
  if (booking.isPending) return <Loading />;
  if (booking.isError) return <LoadFailed error={booking.error} retry={() => void booking.refetch()} />;
  const b = booking.data;
  return (
    <Screen edges={['bottom']}>
      <Txt kind="title">How was it with {b.myRole === 'driver' ? b.passenger.displayName : b.trip.driver.displayName}?</Txt>
      <Row style={{ justifyContent: 'center', paddingVertical: 12 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: n === rating }} accessibilityLabel={`${n} ${n === 1 ? 'star' : 'stars'}`} onPress={() => setRating(n)} style={{ padding: 6 }}>
            <Icon name={n <= rating ? 'star' : 'star-outline'} size={38} color={n <= rating ? colors.yellow : colors.muted} />
          </Pressable>
        ))}
      </Row>
      <Field label="Comment (optional)" value={comment} onChangeText={setComment} multiline maxLength={500} hint="Others can read this." />
      <Problem of={send.error} />
      <Button title="Send rating" disabled={!rating} busy={send.isPending} onPress={() => send.mutate()} />
    </Screen>
  );
}
