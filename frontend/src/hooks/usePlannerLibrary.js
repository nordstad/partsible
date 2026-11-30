import { useEffect, useState } from 'react';

// Keep a failed read distinct from a successfully loaded empty collection.
export function usePlannerLibrary(owner, load) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState(null);
  useEffect(() => {
    if (owner == null) return;
    let current = true;
    load().then(plans => {
      if (current) setState({ owner, attempt, plans });
    }).catch(error => {
      if (current) setState({ owner, attempt, error });
    });
    return () => { current = false; };
  }, [owner, load, attempt]);
  const active = state?.owner === owner && state?.attempt === attempt ? state : null;
  return {
    plans: active?.plans ?? [],
    loading: owner != null && !active,
    error: active?.error,
    retry: () => setAttempt(n => n + 1),
  };
}
