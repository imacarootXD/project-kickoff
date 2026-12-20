import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/** The signed-in person, or null. `ready` is false until the browser has checked. */
export function useSessionUser(): { user: User | null; ready: boolean } {
  const [state, setState] = useState<{ user: User | null; ready: boolean }>({ user: null, ready: false });
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ user: session?.user ?? null, ready: true });
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      setState({ user: s.session?.user ?? null, ready: true });
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return state;
}
