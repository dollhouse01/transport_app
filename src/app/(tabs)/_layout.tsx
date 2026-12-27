import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Party } from '@/api/contract';
import { api, demo, useSession } from '@/state/session';
import { Icon, Row, Txt, type IconName } from '@/ui/kit';
import { live } from '@/ui/parts';
import { colors, font, radius, space } from '@/ui/theme';

export default function TabLayout() {
  const { role } = useSession();
  const { bottom } = useSafeAreaInsets();
  const offers = useQuery({ queryKey: ['negotiations', 'driver'], queryFn: () => api.negotiations('driver'), enabled: role === 'driver', ...live(30000) });
  const waiting = offers.data?.items.filter((n) => n.turn === 'driver').length ?? 0;
  const tab = (title: string, icon: IconName, forRole?: Party, badge?: number) => ({
    title, tabBarBadge: badge || undefined,
    tabBarIcon: ({ color }: { color: unknown }) => <Icon name={icon} size={22} color={String(color)} />,
    ...(forRole && forRole !== role ? { href: null } : {}),
  });
  return (
    <Tabs screenOptions={{
      header: () => <TopBar />, tabBarActiveTintColor: colors.green, tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line, height: 66 + bottom, paddingBottom: bottom + 6, paddingTop: 4 }, tabBarLabelStyle: { fontFamily: font.bold.fontFamily, fontSize: 12, lineHeight: 16 },
      tabBarBadgeStyle: { backgroundColor: colors.lime, color: colors.ink }, sceneStyle: { backgroundColor: colors.bg },
    }}>
      <Tabs.Screen name="index" options={tab('Find a ride', 'search', 'passenger')} />
      <Tabs.Screen name="bookings" options={tab('My trips', 'ticket-outline', 'passenger')} />
      <Tabs.Screen name="offers" options={tab('Offers', 'pricetags-outline', 'driver', waiting)} />
      <Tabs.Screen name="driving" options={tab('Your trips', 'car-outline', 'driver')} />
      <Tabs.Screen name="post" options={tab('Post a trip', 'add-circle-outline', 'driver')} />
      <Tabs.Screen name="account" options={tab('Account', 'person-outline')} />
    </Tabs>
  );
}

function TopBar() {
  const { role, setRole } = useSession();
  const router = useRouter();
  const notes = useQuery({ queryKey: ['notifications'], queryFn: api.notifications, ...live(60000) });
  const unread = notes.data?.unread ?? 0;
  const choose = (next: Party) => {
    if (next === role) return;
    setRole(next);
    router.navigate(next === 'driver' ? '/offers' : '/');
  };
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: colors.lime }}>
      <Row style={styles.bar}>
        <View style={{ flex: 1 }}>
          <Txt numberOfLines={1} style={{ ...font.heavy, fontSize: 20, lineHeight: 25, letterSpacing: -0.4 }}>Ride2Geda</Txt>
          {demo ? <Txt style={{ fontSize: 12, lineHeight: 14 }}>Demo version</Txt> : null}
        </View>
        <View style={styles.switch} accessibilityRole="tablist">
          {(['passenger', 'driver'] as const).map((r) => (
            <Pressable key={r} accessibilityRole="tab" accessibilityState={{ selected: r === role }} onPress={() => choose(r)} style={[styles.side, r === role && styles.on]}>
              <Txt style={{ ...font.bold, fontSize: 14, color: r === role ? colors.white : colors.ink }}>{r === 'driver' ? 'Driver' : 'Passenger'}</Txt>
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'} hitSlop={8} onPress={() => router.push('/notifications')} style={styles.bell}>
          <Icon name="notifications-outline" size={24} />
          {unread ? <View style={styles.dot} /> : null}
        </Pressable>
      </Row>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: space.lg, paddingVertical: space.sm, width: '100%', maxWidth: 560, alignSelf: 'center' },
  switch: { flexDirection: 'row', backgroundColor: 'rgba(21,18,45,0.1)', borderRadius: radius.pill, padding: 3 },
  side: { minHeight: 38, paddingHorizontal: 13, justifyContent: 'center', borderRadius: radius.pill },
  on: { backgroundColor: colors.ink },
  bell: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 8, right: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.red, borderWidth: 1.5, borderColor: colors.lime },
});
