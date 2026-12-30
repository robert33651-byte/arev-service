import React from 'react';
import { createRoot } from 'react-dom/client';
import { DirObjects } from "../arev-service/mobile/src/dir/DirObjects.js";
import { AlertHost } from './shim/rn.js';
const iso = (d) => new Date(Date.now() - d * 864e5).toISOString();
const P = (i, o) => ({ id: 'q' + i, name: 'Օբ ' + i, client_name: 'Հաճախորդ ' + i, kind: 'client', firm: i % 2 ? 'ae' : 'eb', lat: 40, lng: 44, active: true, stage: 1, stage_at: iso(1), ...o });
const places = [...Array(29)].map((_, i) => P(i, i < 10 ? { stage_done: true } : i < 18 ? { dir_own: true, stage: null } : {}));
const leads = [...Array(6)].map((_, i) => ({ id: 'w' + i, client_name: 'Նոր ' + i, firm: 'ae', stage: i < 2 ? 'closed' : 'new', need_meas: i === 3, created_at: iso(2) }));
const ctx = { d: { reqs: [], places, leads, staff: [], defs: { ae: [{ firm: 'ae', idx: 1, name: 'Փուլ' }], eb: [{ firm: 'eb', idx: 1, name: 'Փուլ' }], hh: [] }, roles: {} }, dec: {}, decCounts: {}, load: async () => {}, back: { current: null }, inner: { current: null }, openObj: () => {}, openObject: () => {}, openLead: () => {}, openMap: () => {}, setInner: () => {}, go: () => {}, me: {} };
function Root() { return <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#c2d2ca' }}><DirObjects ctx={ctx} /><AlertHost /></div>; }
createRoot(document.getElementById('root')).render(<Root />);
