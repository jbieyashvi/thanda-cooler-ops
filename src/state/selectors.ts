import { useMemo } from 'react';
import { useStore } from './store';
import { viewCooler, type CoolerView } from '../data/derive';

/** All coolers in the selected zone with derived priority/evidence. */
export function useViews(): CoolerView[] {
  const { state } = useStore();
  return useMemo(
    () =>
      state.coolers
        .filter((c) => state.zone === 'All' || c.zone === state.zone)
        .map((c) => viewCooler(c, state.issues, state.requests)),
    [state.coolers, state.issues, state.requests, state.zone],
  );
}

export function useCooler(id: string | null | undefined) {
  const { state } = useStore();
  return useMemo(() => {
    if (!id) return undefined;
    const c = state.coolers.find((x) => x.id === id);
    return c ? viewCooler(c, state.issues, state.requests) : undefined;
  }, [id, state.coolers, state.issues, state.requests]);
}
