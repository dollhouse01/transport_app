import { useState } from 'react';
import { Linking } from 'react-native';
import { api } from '@/state/session';
import { currentPosition } from '@/state/TripTracker';
import { useAction } from '@/state/useAction';
import { Button, Notice, Sheet, Txt } from './kit';
import { Problem } from './parts';

export function Sos({ tripId }: { tripId: string }) {
  const [open, setOpen] = useState(false);
  const send = useAction(async () => {
    const at = await currentPosition();
    return api.sos(tripId, at ? { lat: at.lat, lng: at.lng } : {});
  });
  return (
    <>
      <Button title="SOS" kind="danger" icon="warning-outline" onPress={() => { send.reset(); setOpen(true); }} />
      <Sheet open={open} onClose={() => setOpen(false)} title="Emergency">
        <Txt>If you are in danger, call 112 first.</Txt>
        <Button title="Call 112" kind="danger" icon="call-outline" onPress={() => void Linking.openURL('tel:112')} />
        {send.isSuccess ? <Notice title="Alert sent">InterRide&apos;s safety team has your trip details. Reference {send.data.reference}.</Notice> : (
          <>
            <Problem of={send.error} />
            <Button title="Alert InterRide's safety team" kind="plain" busy={send.isPending} onPress={() => send.mutate()} />
            <Txt kind="small">This sends your trip and, if you allow it, your position.</Txt>
          </>
        )}
      </Sheet>
    </>
  );
}
