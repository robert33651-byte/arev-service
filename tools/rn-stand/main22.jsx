import React from 'react';
import { createRoot } from 'react-dom/client';
import { DirObject } from "../arev-stadii/mobile/src/dir/DirObject.js";
import { DirLead } from "../arev-stadii/mobile/src/dir/DirLead.js";
import { AlertHost } from './shim/rn.js';
function Root() { const [, up] = React.useState(0), [v, setV] = React.useState(window.__START); window.__UP = () => up((x) => x + 1); const F = window.__FX, defs = { ae: [], ae0: [], eb: [], hh: [] }; F.stage_defs.slice().sort((a, b) => a.idx - b.idx).forEach((d) => defs[d.firm] && defs[d.firm].push(d));
  const ctx = { uid: window.__UID, d: { reqs: [], places: F.places, leads: F.leads, staff: F.staff, defs, roles: {} }, dec: {}, load: async () => up((x) => x + 1), back: { current: null }, inner: { current: null }, openObj: (id) => setV({ id }), openLead: (l) => setV({ lead: l }), openPerson() {}, go() {}, nav() {} };
  return <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#c2d2ca' }}>{v.lead ? <DirLead key="l" ctx={ctx} lead={F.leads.find((l) => l.id === v.lead.id) || v.lead} onBack={() => {}} /> : <DirObject key={v.id} ctx={ctx} id={v.id} onBack={() => {}} />}<AlertHost /></div>; }
createRoot(document.getElementById('root')).render(<Root />);
