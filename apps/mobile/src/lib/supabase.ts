import { createClient } from '@supabase/supabase-js';
import { SecureSessionStorage } from './secureSessionStorage';
import { supabaseFetch } from './supabaseFetch';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY. Copy apps/mobile/.env.example to apps/mobile/.env and fill in your Supabase project values.',
  );
}

// Only the public anon key ever reaches the mobile app. RLS on the database
// enforces what an authenticated user can read/write with it; the
// service-role key used for privileged backend operations never ships here.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: new SecureSessionStorage(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  // Sign-in and database requests give up after a while rather than hang (supabaseFetch.ts).
  global: { fetch: supabaseFetch },
});
