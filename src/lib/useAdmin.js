import { useEffect, useSyncExternalStore } from 'react';
import { getState, startAuth, subscribe } from './auth.js';

export function useAdmin() {
  useEffect(() => { startAuth(); }, []);
  return useSyncExternalStore(subscribe, getState);
}
