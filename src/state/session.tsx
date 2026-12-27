import { focusManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { AppError, type InterRideApi } from '@/api/client';
import type { Me, Party, Session } from '@/api/contract';
import { DemoBackend } from '@/api/demo';
import { HttpApi } from '@/api/http';
import { registerForPush, unregisterPush } from './push';
import { connectRealtime } from './realtime';
import { demoStore, tokenStore } from './storage';

const BASE = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 2000, retry: (count, e) => count < 2 && e instanceof AppError && e.code === 'NETWORK' },
    mutations: { networkMode: 'always' },
  },
});

let signedOut: () => void = () => {};
const http = BASE ? new HttpApi(BASE, tokenStore, () => signedOut()) : null;
/** Set only when the app was built without a server address. */
export const demo = http ? null : new DemoBackend({ ...demoStore, latencyMs: 250 });
export const api: InterRideApi = http ?? demo!;

type Status = 'loading' | 'offline' | 'signed-out' | 'signed-in';
interface SessionValue {
  status: Status;
  role: Party;
  setRole(role: Party): void;
  signIn(session: Session): void;
  signOut(): Promise<void>;
  retry(): void;
}
const Ctx = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [role, setRole] = useState<Party>('passenger');

  const start = useCallback(() => {
    (http ?? demo!).restore()
      .then((ok) => setStatus(ok ? 'signed-in' : 'signed-out'))
      .catch(() => setStatus('offline'));
  }, []);

  useEffect(() => {
    signedOut = () => { queryClient.clear(); setRole('passenger'); setStatus('signed-out'); };
    start();
    const sub = AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
    return () => sub.remove();
  }, [start]);

  useEffect(() => {
    if (status !== 'signed-in' || !http || !BASE) return;
    void registerForPush(http);
    return connectRealtime(new URL(BASE).origin, http, queryClient);
  }, [status]);

  const value = useMemo<SessionValue>(() => ({
    status, role, setRole, retry: () => { setStatus('loading'); start(); },
    signIn: (s) => { queryClient.clear(); queryClient.setQueryData(['me'], s.user); setStatus('signed-in'); },
    signOut: async () => {
      if (http) await unregisterPush(http);
      await api.logout();
      signedOut();
    },
  }), [status, role, start]);

  return <QueryClientProvider client={queryClient}><Ctx value={value}>{children}</Ctx></QueryClientProvider>;
}

export function useSession() {
  const value = use(Ctx);
  if (!value) throw new Error('useSession needs SessionProvider');
  return value;
}

export const useMe = () => useQuery<Me>({ queryKey: ['me'], queryFn: api.me });
export const useConfig = () => useQuery({ queryKey: ['config'], queryFn: api.config, staleTime: 10 * 60000 });
