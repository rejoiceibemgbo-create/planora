"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/**
 * Lightweight client-side Supabase auth observer.
 * Preserves local mode when signed out or when Supabase is not yet configured.
 */
export function useAuth() {
  const configured = isSupabaseConfigured();
  const [state, setState] = useState({
    user: null,
    loading: configured,
    error: null,
  });

  useEffect(() => {
    if (!configured) return undefined;

    const supabase = createClient();
    if (!supabase) return undefined;

    let active = true;

    supabase.auth
      .getUser()
      .then(({ data, error }) => {
        if (!active) return;
        setState({
          user: error ? null : data?.user || null,
          loading: false,
          error: error && error.name !== "AuthSessionMissingError" ? error : null,
        });
      })
      .catch((error) => {
        if (!active) return;
        setState({ user: null, loading: false, error });
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setState({
        user: session?.user || null,
        loading: false,
        error: null,
      });
    });

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [configured]);

  const signOut = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) return { error: null };

    const { error } = await supabase.auth.signOut();
    if (!error) {
      setState({ user: null, loading: false, error: null });
    }
    return { error };
  }, []);

  return {
    user: state.user,
    loading: state.loading,
    error: state.error,
    configured,
    signOut,
  };
}
