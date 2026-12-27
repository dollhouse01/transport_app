import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import type { Notification } from '@/api/contract';
import { linkFor } from '@/lib/links';
import type { InterRideApi } from '@/api/client';

let registered: string | null = null;

/** Sends this phone's FCM (or APNs) token to the backend. The app works the same without it. */
export async function registerForPush(api: InterRideApi) {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Trips and offers', importance: AndroidImportance.HIGH });
    }
    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted || (current.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
    if (!granted) return;
    const token = String((await Notifications.getDevicePushTokenAsync()).data);
    await api.registerDevice({ token, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
    registered = token;
  } catch (e) {
    // Builds without a Firebase file can't get a token.
    console.warn('Push notifications are off:', e);
  }
}

export async function unregisterPush(api: InterRideApi) {
  if (!registered) return;
  await api.unregisterDevice(registered).catch(() => {});
  registered = null;
}

/** Opens the right screen when a push is tapped, also when that tap started the app. */
export function openTappedPushes() {
  if (Platform.OS === 'web') return () => {};
  const open = (r: Notifications.NotificationResponse) => {
    const { type, ...data } = (r.notification.request.content.data ?? {}) as { type?: Notification['type'] } & Notification['data'];
    const to = type && linkFor({ type, data });
    router.push(to ? to.href : '/notifications');
    Notifications.clearLastNotificationResponse();
  };
  const first = Notifications.getLastNotificationResponse();
  if (first) open(first);
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
