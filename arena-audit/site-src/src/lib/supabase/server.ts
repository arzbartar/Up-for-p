import "server-only";
import { createClient } from "@supabase/supabase-js";

let _client: ReturnType<typeof createClient> | null = null;

export function getSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ivfdsnewcwgktnecqslp.supabase.co";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceKey) return null;

  if (!_client) {
    _client = createClient(url, serviceKey, {
      auth: { persistSession: false },
    });
  }
  return _client;
}
