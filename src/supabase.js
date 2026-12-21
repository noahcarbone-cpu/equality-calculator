import { createClient } from '@supabase/supabase-js';

// The URL and publishable key are public by design; access is controlled by row-level security.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://hpuypfdpiyxcjdqaijxx.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_ZxWKaY1u4PTtfdjA8wu7EQ_65YvL-fD';

export const sb = createClient(url, key, { auth: { flowType: 'implicit', persistSession: true, detectSessionInUrl: true } });
