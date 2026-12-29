// Тот же вход, что на странице «kassa»: живёт, пока открыта вкладка.
import { createClient as cc } from '@supabase/supabase-js/dist/module/index.js';
const C = window.AREV_CONFIG || {};
export const createClient = (url, key) => cc(C.SUPABASE_URL || url, C.SUPABASE_ANON_KEY || key, { auth: { storage: window.sessionStorage, storageKey: 'arev-kassa-login', autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } });
