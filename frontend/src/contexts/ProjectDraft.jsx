import { createContext, useContext, useState } from 'react';
import { useLocation } from 'react-router-dom';

export const draftRoutes = { board: '/cutting', sheet: '/sheet-cutting', tile: '/tile-layout', wallpaper: '/wallpaper' };
const DraftContext = createContext({});
export const useProjectDraft = () => useContext(DraftContext);

// Keep the original in memory across planner visits. Only an opaque reference
// goes into history, so revisiting an older entry cannot open a different plan.
export function ProjectDraftProvider({ children }) {
  const [draft, setDraft] = useState(null);
  const { pathname, state } = useLocation();
  const selected = draft && state?.draftId === draft.id ? draft.plans[state.index] : null;
  const plan = selected && draftRoutes[selected.type] === pathname ? selected : null;
  return <DraftContext.Provider value={{ draft, setDraft, plan }}>
    {children}
  </DraftContext.Provider>;
}
