import { BricolageGrotesque_500Medium } from '@expo-google-fonts/bricolage-grotesque/500Medium';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from '@/state/session';
import { openTappedPushes } from '@/state/push';
import { TripTracker } from '@/state/TripTracker';
import { Button, Empty, Screen } from '@/ui/kit';
import { colors, font } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync();

export default function Root() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SessionProvider><Navigation /></SessionProvider>
    </SafeAreaProvider>
  );
}

function Navigation() {
  const { status, retry } = useSession();
  const [fonts, fontError] = useFonts({ BricolageGrotesque_500Medium, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold });
  const ready = status !== 'loading' && (fonts || !!fontError);
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  useEffect(() => (status === 'signed-in' ? openTappedPushes() : undefined), [status]);
  if (!ready) return null;
  if (status === 'offline') {
    return (
      <Screen edges={['top']}>
        <Empty icon="cloud-offline-outline" title="No connection" body="Ride2Geda couldn't be reached. You are still signed in." action={<Button title="Try again" onPress={retry} />} />
      </Screen>
    );
  }
  const signedIn = status === 'signed-in';
  return (
    <>
      {signedIn ? <TripTracker /> : null}
      <Stack screenOptions={{
        headerStyle: { backgroundColor: colors.bg }, headerShadowVisible: false, headerTintColor: colors.green, headerTitleStyle: { color: colors.ink, fontFamily: font.bold.fontFamily },
        contentStyle: { backgroundColor: colors.bg }, headerBackButtonDisplayMode: 'minimal',
      }}>
        <Stack.Protected guard={signedIn} redirectTo="/welcome">
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="trip/[id]" options={{ title: 'Trip' }} />
          <Stack.Screen name="offer/[id]" options={{ title: 'Offer' }} />
          <Stack.Screen name="checkout/[id]" options={{ title: 'Pay for your seat' }} />
          <Stack.Screen name="demo-checkout" options={{ title: 'Demo payment page' }} />
          <Stack.Screen name="payment" options={{ title: 'Payment' }} dangerouslySingular />
          <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
          <Stack.Screen name="chat/[id]" options={{ title: 'Messages' }} />
          <Stack.Screen name="review/[id]" options={{ title: 'Rate this journey' }} />
          <Stack.Screen name="problem/[id]" options={{ title: 'Report a problem' }} />
          <Stack.Screen name="drive/[id]" options={{ title: 'Your trip' }} />
          <Stack.Screen name="drive/edit" options={{ title: 'Edit trip' }} />
          <Stack.Screen name="driver/verification" options={{ title: 'Driver verification' }} />
          <Stack.Screen name="driver/vehicle" options={{ title: 'Add a vehicle' }} />
          <Stack.Screen name="driver/earnings" options={{ title: 'Earnings' }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="profile" options={{ title: 'Your details' }} />
          <Stack.Screen name="identity" options={{ title: 'Identity check' }} />
          <Stack.Screen name="wallet" options={{ title: 'Wallet' }} />
          <Stack.Screen name="support" options={{ title: 'Help and reports' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn} redirectTo="/">
          <Stack.Screen name="(auth)/welcome" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)/sign-up" options={{ title: 'Create account' }} />
          <Stack.Screen name="(auth)/verify" options={{ title: 'Verify your number' }} />
          <Stack.Screen name="(auth)/sign-in" options={{ title: 'Sign in' }} />
          <Stack.Screen name="(auth)/reset" options={{ title: 'Reset password' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
