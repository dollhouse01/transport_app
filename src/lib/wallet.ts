/** The payment gateway refuses smaller card payments. Same as SMALLEST_CARD_PAYMENT in the API. */
const SMALLEST_CARD_KOBO = 10000;

/** How much of a booking the wallet pays. It leaves a little for the card rather than an amount too small to charge. */
export function walletPart(totalKobo: number, availableKobo: number): number {
  const most = Math.min(totalKobo, availableKobo);
  const card = totalKobo - most;
  return card > 0 && card < SMALLEST_CARD_KOBO ? Math.max(0, totalKobo - SMALLEST_CARD_KOBO) : most;
}
