import { createContext, useContext, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

export const adminTabs = [
  ["orders", "commandes"],
  ["slots", "créneaux"],
  ["catalog", "catalogue"],
  ["emails", "notifications"],
  ["benefits", "bons et promos"],
] as const;
export type AdminView = (typeof adminTabs)[number][0];
type AdminNavigation = {
  email: string;
  signOut: () => Promise<void>;
  view: AdminView;
  locked: boolean;
  selectView: (view: AdminView) => void;
};
const Context = createContext<{
  navigation: AdminNavigation | null;
  setNavigation: Dispatch<SetStateAction<AdminNavigation | null>>;
} | null>(null);

export function AdminNavigationProvider({ children }: { children: ReactNode }) {
  const [navigation, setNavigation] = useState<AdminNavigation | null>(null);
  return (
    <Context.Provider value={{ navigation, setNavigation }}>
      {children}
    </Context.Provider>
  );
}
export function useAdminNavigation() {
  const context = useContext(Context);
  if (!context) throw new Error("AdminNavigationProvider manquant");
  return context;
}
