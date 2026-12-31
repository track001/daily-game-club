import {createClient} from '@supabase/supabase-js';
// Public browser credentials only. Never place a service-role key here.
const url=import.meta.env.VITE_SUPABASE_URL || 'https://txlqcasoytjcczckmcps.supabase.co';
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_LSUjkUHmaKMVrkNej6wHdA_941AJc_z';
// Capture the callback before Supabase removes the one-use authorization code.
export const oauthReturn=typeof location!=='undefined'&&new URLSearchParams(location.search).has('code');
export const supabase=createClient(url,key,{auth:{storageKey:'dgc-auth-v2',flowType:'pkce',detectSessionInUrl:true}});
