export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";

  let hasValidUrl = false;
  if (url) {
    try {
      const parsed = new URL(url);
      hasValidUrl =
        parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      hasValidUrl = false;
    }
  }

  return {
    url,
    anonKey,
    hasValidUrl,
    isConfigured: hasValidUrl && anonKey.length > 0,
  };
}

export function isSupabaseConfigured() {
  return getSupabaseConfig().isConfigured;
}
