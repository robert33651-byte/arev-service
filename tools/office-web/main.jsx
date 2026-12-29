// Рабочее место офисного сотрудника: то же приложение, что на телефоне, открытое на странице «kassa/office/».
import './shims/hydate';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../../mobile/App.js';
import { supabase } from '../../mobile/src/supabase';
import { initBack } from './shims/rn';
import { unsent } from './shims/expo-file-system';

const out = () => window.location.replace('../');   // вход и касса — на прежней странице
window.addEventListener('beforeunload', (e) => { if (unsent()) { e.preventDefault(); e.returnValue = ''; } });

(async () => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return out();
  const r = await supabase.from('staff').select('kind,status,web_access,is_cashier').eq('id', data.session.user.id).maybeSingle();
  const s = r.data;
  if (!r.error && !(s && s.kind === 'office' && s.status === 'approved' && s.web_access && !s.is_cashier)) return out();
  supabase.auth.onAuthStateChange((e) => { if (e === 'SIGNED_OUT') out(); });
  initBack();
  document.documentElement.lang = 'hy';
  createRoot(document.getElementById('root')).render(<App />);
})();
