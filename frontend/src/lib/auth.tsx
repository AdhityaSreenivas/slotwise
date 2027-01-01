import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import { z } from 'zod';
import { api, ApiError, getToken, setToken } from '../api/client';
import * as s from '../api/schemas';

const session = z.object({ user: s.user, token: z.string() });

interface Auth {
  user: s.User | null;
  loading: boolean;
  signIn: (path: 'login' | 'register', body: Record<string, string>) => Promise<s.User>;
  signOut: () => void;
}
const Context = createContext<Auth | null>(null);
export const useAuth = () => useContext(Context)!;

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const me = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      if (!getToken()) return null;
      try {
        return (await api('/auth/me', z.object({ user: s.user }))).user;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          setToken(null);
          return null;
        }
        throw e;
      }
    },
    refetchInterval: 60_000,
  });
  // Drops everything the last person could see. 'me' itself stays in the cache: removing it
  // would cut this component off from later updates.
  const switchTo = (user: s.User | null) => {
    client.setQueryData(['me'], user);
    void client.resetQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
  };
  const value: Auth = {
    user: me.data ?? null,
    loading: me.isPending,
    signIn: async (path, body) => {
      const result = await api(`/auth/${path}`, session, { method: 'POST', body });
      setToken(result.token);
      switchTo(result.user);
      return result.user;
    },
    signOut: () => {
      setToken(null);
      switchTo(null);
    },
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
