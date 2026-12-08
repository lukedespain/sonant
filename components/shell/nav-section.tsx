'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/**
 * Lets a page tell the sidebar which item it belongs to when the address does
 * not say: a practice brief lives at /briefs/<id>, like a library request.
 */
const Ctx = createContext<{ section: string | null; setSection: (s: string | null) => void }>({
  section: null,
  setSection: () => {},
});

export function NavSectionProvider({ children }: { children: ReactNode }) {
  const [section, setSection] = useState<string | null>(null);
  return <Ctx.Provider value={{ section, setSection }}>{children}</Ctx.Provider>;
}

export function useNavSection() {
  return useContext(Ctx).section;
}

/** Render on a page to claim a sidebar item while it is open. */
export function NavSection({ value }: { value: string }) {
  const { setSection } = useContext(Ctx);
  useEffect(() => {
    setSection(value);
    return () => setSection(null);
  }, [value, setSection]);
  return null;
}
