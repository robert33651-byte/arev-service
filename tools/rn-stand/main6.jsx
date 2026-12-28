import React from 'react';
import { createRoot } from 'react-dom/client';
import { DirGive } from '../arev-service/mobile/src/dir/DirGive.js';
import { TaskBar } from '../arev-service/mobile/src/dir/DirTasks.js';
import { setOffice } from '../arev-service/mobile/src/office.js';
import { loadLang } from '../arev-service/mobile/src/i18n';
import { AlertHost } from './shim/rn.js';
setOffice({ office_place: 'of' });
const P = [{ id: 'p1', name: 'Կայան 10կՎտ', client_name: 'Անի', firm: 'eb', kind: 'client' }, { id: 'of', name: 'Գրասենյակ', firm: 'common', dir_own: true, kind: 'client' }];
const ctx = { uid: 'a', d: { reqs: [], places: P, staff: [{ id: 's1', name: 'Վիգեն Փորձյան' }] }, load: async () => {} };
function Root() { const [d, setD] = React.useState({ staff: 's1', due: null, photos: [], sum: 20000 }); window.__draft = d; const m = location.hash;
  return <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#c2d2ca' }}>{m === '#task' ? <div style={{ marginTop: 'auto' }}><TaskBar ctx={ctx} draft={d} setDraft={setD} onClose={() => {}} p={P[0]} /></div> : <DirGive ctx={ctx} visible onClose={() => {}} onDone={() => {}} />}<AlertHost /></div>; }
loadLang().then(() => createRoot(document.getElementById('root')).render(<Root />));
