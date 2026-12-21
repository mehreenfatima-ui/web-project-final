import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api } from "../services/api.js";
import { useAuth } from "./AuthContext.jsx";

const PreferencesContext = createContext(null);
const KEY = "interests";

const readLocal = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch { return []; }
};

// Remembers what the visitor likes (waterfalls, lakes...) on every page.
// Kept in this browser for everyone; for logged-in users it is also saved to their account.
export function PreferencesProvider({ children }) {
  const { user, token } = useAuth();
  const [taxonomy, setTaxonomy] = useState([]);
  const [selected, setSelected] = useState(readLocal);
  const syncedFor = useRef(null); // id of the user whose saved list has been loaded
  const hadUser = useRef(false);

  useEffect(() => {
    api("/interests").then((d) => setTaxonomy(d.interests)).catch(() => {});
  }, []);

  // On login: use the saved list from the account. If the account has none yet, save what was picked before logging in.
  useEffect(() => {
    if (!user) { syncedFor.current = null; return; }
    let active = true;
    api("/me/preferences", { token })
      .then((d) => {
        if (!active) return;
        if (d.interests.length) {
          setSelected(d.interests);
          try { localStorage.setItem(KEY, JSON.stringify(d.interests)); } catch {}
        } else if (selected.length) {
          api("/me/preferences", { method: "PUT", token, body: { interests: selected } }).catch(() => {});
        }
        syncedFor.current = user.id;
      })
      .catch(() => {});
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // On logout: forget the list so the next person on this browser starts fresh
  useEffect(() => {
    if (user) { hadUser.current = true; return; }
    if (hadUser.current) {
      hadUser.current = false;
      setSelected([]);
      try { localStorage.removeItem(KEY); } catch {}
    }
  }, [user]);

  const update = (next) => {
    setSelected(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
    if (user && syncedFor.current === user.id) {
      api("/me/preferences", { method: "PUT", token, body: { interests: next } }).catch(() => {});
    }
  };
  const toggle = (key) => update(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  const clear = () => update([]);
  const setAll = (list) => update(list);

  return (
    <PreferencesContext.Provider value={{ taxonomy, selected, toggle, clear, setAll }}>
      {children}
    </PreferencesContext.Provider>
  );
}

export const usePreferences = () => useContext(PreferencesContext);
