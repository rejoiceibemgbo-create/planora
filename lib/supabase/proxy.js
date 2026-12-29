import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

/**
 * Refreshes Supabase auth session cookies on incoming requests.
 * IMPORTANT: Never redirects signed-out users to /login so Planora stays
 * fully usable in localStorage mode during Stage 4A.
 */
export async function updateSession(request) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Always call getUser() (not getSession()) so Supabase Auth verifies the token.
  try {
    await supabase.auth.getUser();
  } catch (error) {
    console.warn("Supabase session refresh skipped:", error?.message || error);
  }

  return supabaseResponse;
}
