import { useMutation, useQueryClient } from '@tanstack/react-query';

/** Runs a change on the server, then refreshes whatever is on screen, also when it failed: the state may have moved on. */
export function useAction<In = void, Out = unknown>(work: (input: In) => Promise<Out>, done?: (out: Out) => void) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: work,
    onSuccess: (out) => done?.(out),
    onSettled: () => { void cache.invalidateQueries(); },
  });
}
