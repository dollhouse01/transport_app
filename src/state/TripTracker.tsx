import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useEffect } from 'react';
import { api } from './session';

/**
 * Sends the driver's position while one of their trips is in progress and the app is open.
 * It stops by itself when the trip completes or is cancelled, because the trip is then no longer in progress.
 */
export function TripTracker() {
  const { data } = useQuery({ queryKey: ['my-trips'], queryFn: api.myTrips });
  const tripId = data?.items.find((t) => t.status === 'in_progress')?.id;

  useEffect(() => {
    if (!tripId) return;
    let sub: Location.LocationSubscription | null = null;
    let stopped = false;
    void (async () => {
      try {
        if (!(await Location.getForegroundPermissionsAsync()).granted) return;
        const started = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 20000, distanceInterval: 100 }, (p) => {
          // A lost reading is not queued: the next one replaces it, and passengers see the time of the last one that arrived.
          api.sendLocation(tripId, { lat: p.coords.latitude, lng: p.coords.longitude, recordedAt: new Date(p.timestamp).toISOString() }).catch(() => {});
        });
        if (stopped) started.remove(); else sub = started;
      } catch { /* location is off on this phone; the driver's trip screen says so */ }
    })();
    return () => { stopped = true; sub?.remove(); };
  }, [tripId]);

  return null;
}

export async function currentPosition() {
  try {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return null;
    const p = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((r) => setTimeout(() => r(null), 8000)),
    ]);
    return p && { lat: p.coords.latitude, lng: p.coords.longitude, recordedAt: new Date(p.timestamp).toISOString() };
  } catch {
    return null;
  }
}
