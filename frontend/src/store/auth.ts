import type { SupabaseClient } from "@supabase/supabase-js";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { API } from "@/lib/api";
import type { User } from "@/types";

interface AuthState {
  mode: "local" | "supabase" | null;
  /** Switched on or off in backend/.env. Both start as off until the server answers. */
  accounts: boolean;
  downloads: boolean;
  token: string | null;
  user: User | null;
  dialog: boolean;
  setDialog: (open: boolean) => void;
  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
  accessToken: () => Promise<string | null>;
}
let supabase: SupabaseClient | null = null;

async function profile(token: string): Promise<User> {
  const r = await fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail ?? "Sign-in failed.");
  return r.json();
}

export const useAuth = create<AuthState>()(
  persist(
    (set, state) => ({
      mode: null, accounts: false, downloads: false, token: null, user: null, dialog: false,
      setDialog: (dialog) => set({ dialog }),
      async init() {
        try {
          const c = await (await fetch(`${API}/auth/config`)).json();
          set({ mode: c.mode, accounts: !!c.accounts, downloads: !!c.downloads });
          if (!c.accounts) { set({ token: null, user: null }); return; }
          if (c.mode === "supabase" && c.supabase_url && c.supabase_anon_key) {
            const { createClient } = await import("@supabase/supabase-js");
            supabase = createClient(c.supabase_url, c.supabase_anon_key);
            const s = (await supabase.auth.getSession()).data.session;
            set(s ? { user: await profile(s.access_token) } : { user: null, token: null });
          } else if (state().token) set({ user: await profile(state().token!) });
        } catch (e) {
          if (!(e instanceof TypeError)) set({ token: null, user: null });
        }
      },
      async signIn(email, password) {
        if (supabase) {
          const { data, error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) throw new Error(error.message);
          set({ user: await profile(data.session.access_token), dialog: false });
          return;
        }
        const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.detail ?? "Sign-in failed.");
        set({ token: d.token, user: d.user, dialog: false });
      },
      signOut() { supabase?.auth.signOut(); set({ token: null, user: null }); },
      async accessToken() { return supabase ? ((await supabase.auth.getSession()).data.session?.access_token ?? null) : state().token; },
    }),
    { name: "fireguard-auth", partialize: (s) => ({ token: s.token }) },
  ),
);

const RANK = { viewer: 0, analyst: 1, admin: 2 };
export const useCan = (role: keyof typeof RANK) => useAuth((s) => !!s.user && RANK[s.user.role] >= RANK[role]);
