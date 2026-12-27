# Ride2Geda mobile app

One React Native (Expo) app for passengers and drivers of Ride2Geda, the Nigerian seat-sharing marketplace: short rides around Abuja, and trips between cities. The backend and admin console live in `dollhouse01/transport`.

## Run it

Node 22 or newer.

```bash
npm install
npm run web        # quickest look, in a browser
npm run android    # needs Android Studio, or a phone with a development build
```

Without any settings the app starts as a **demo**: made-up trips and drivers, no server, no real money, everything kept on the phone. The verification code is 123456. Dashed boxes play the other side: the reviewer, the driver, or the payment page.

To use the real backend, copy `.env.example` to `.env`, set `EXPO_PUBLIC_API_URL` and restart.

Every push also builds an installable Android file: open the *Mobile app* run under Actions and download `ride2geda-android`. Set the repository variable `RIDE2GEDA_API_URL` to make those builds use a server; it must be https.

## Checks

```bash
npm run typecheck && npm run lint && npm test
```

## Where things are

| Path | What |
|---|---|
| `src/app` | Screens; the file path is the route. `(tabs)` holds the passenger and driver tabs |
| `src/api/contract.ts` | The backend's types, copied from `apps/api/contract/interride-api.ts` in `dollhouse01/transport`. Never edit it here |
| `src/api/http.ts` | The live API: sign-in renewal, safe repeats of payments and offers |
| `src/api/demo.ts` | The demo backend, with the same rules |
| `src/state` | Session, live updates, push notifications, trip position |
| `src/ui`, `src/lib` | Shared pieces, and formatting of money, dates and phone numbers |

## Rules the code keeps

- The server decides. Buttons come from the `can` part of each record, and a payment counts only when `GET /payments/:reference` says so.
- Money is whole kobo. Times are shown in Nigerian time whatever the phone says.
- The car's position is sent only while a trip is in progress and the app is open, and is always shown with its age.
- Sign-in tokens are kept in the phone's secure storage.
- The selfie for a verification comes from the face check, never from the gallery. The phone's face detector (`src/lib/liveness.ts`) only decides when to take each photo; the server says whether the check passed. The photos are deleted from the phone once sent, and a check answered by the test provider says so on screen.

## Before release

- Run the server with its own face check switched on. Until then every check is a test, and the app says so.
- Try the face check on several phones: the angles in `src/lib/liveness.ts` were chosen without one. The browser build has no camera and sends drawings.
- Firebase: add `google-services.json` and set `android.googleServicesFile` in `app.json`. Until then there are no push notifications.
- Choose the final Android package name (`com.ride2geda.app` for now); it cannot change after the first Play Store upload.
- A release signing key, and published Terms of Service and Privacy Policy to link from sign-up.
