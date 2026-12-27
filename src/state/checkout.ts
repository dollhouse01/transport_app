import type { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { demo } from './session';

const PAYMENT_RETURN = 'ride2geda://payment';

/** Opens the gateway's page, for a booking or a wallet top-up. However it closes, the next screen asks the server what happened. */
export async function openCheckout(router: ReturnType<typeof useRouter>, reference: string, checkoutUrl: string) {
  const params = { reference };
  // No address: the wallet paid for everything.
  if (checkoutUrl && demo) { router.push({ pathname: '/demo-checkout', params }); return; }
  if (checkoutUrl) await WebBrowser.openAuthSessionAsync(checkoutUrl, PAYMENT_RETURN);
  router.navigate({ pathname: '/payment', params });
}
