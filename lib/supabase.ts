import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  // Throwing here makes misconfiguration obvious during development.
  // We only call this from the app (not from server scripts), so it's safe.
  throw new Error(
    "Missing Supabase env vars. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in your .env."
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // DEV BYPASS: persistSession and autoRefreshToken disabled to silence
    // token-refresh errors while the auth gate is bypassed.
    // Restore both to `true` when auth is working again.
    persistSession: false,
    storage: AsyncStorage,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

