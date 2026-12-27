import type { City, PublicConfig, Trip, TripRules } from '@/api/contract';

/** The big city a place belongs to, or the place itself. */
const around = (c: City) => c.metro ?? c.id;

/** A short ride in and around one big city. */
export const isLocal = (a: City, b: City) => around(a) === around(b);

/** Why a driver can't post a trip between two places, or null. */
export function routeError(from: City | undefined, to: City | undefined): string | null {
  if (!to) return 'Choose a place.';
  if (!from) return null;
  if (from.id === to.id) return 'Choose a different place.';
  return !isLocal(from, to) && from.state === to.state ? 'Choose a place in another state.' : null;
}

/** Short rides and long trips have their own fee, times and refund rules. */
export const rulesFor = (config: PublicConfig, trip: Pick<Trip, 'scope'>): TripRules => (trip.scope === 'local' ? config.local : config);

/** For a list to pick from: cities with their areas come first, each followed by its areas. */
export function placeOptions(cities: City[]) {
  const big = cities.filter((c) => cities.some((x) => x.metro === c.id));
  const rest = cities.filter((c) => !c.metro && !big.includes(c));
  return [
    ...big.flatMap((b) => [
      { value: b.id, label: b.name, detail: `${b.state}, all areas` },
      ...cities.filter((c) => c.metro === b.id).map((c) => ({ value: c.id, label: c.name, detail: `Around ${b.name}` })),
    ]),
    ...rest.map((c) => ({ value: c.id, label: c.name, detail: c.state })),
  ];
}

/** The routes Ride2Geda opens with. Only those the server knows are shown. */
const LAUNCH: [string, string][] = [['abuja', 'abuja'], ['abuja', 'makurdi'], ['abuja', 'gboko'], ['abuja', 'otukpo']];
export function launchRoutes(cities: City[]) {
  return LAUNCH.flatMap(([a, b]) => {
    const from = cities.find((c) => c.id === a);
    const to = cities.find((c) => c.id === b);
    return from && to ? [{ from: a, to: b, label: a === b ? `Within ${from.name}` : `${from.name} to ${to.name}` }] : [];
  });
}
