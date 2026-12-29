import React from 'react';
import { createRoot } from 'react-dom/client';
import { ScrollView } from './shim/rn.js';
import { FuelPeriod } from '../arev-service/mobile/src/dir/DirMore3.js';
import { loadLang } from '../arev-service/mobile/src/i18n';
const f = new Date(Date.now() - 20 * 864e5).toISOString();
const bal = { s1: { from: f, got: 22000, km: 297, due: 13400, left: 8600, rate: 4500 }, s2: { from: f, got: 10000, km: 861, due: 53400, left: -43400, rate: 6200 }, s3: { from: null } };
loadLang().then(() => createRoot(document.getElementById('root')).render(<div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#c2d2ca' }}><ScrollView contentContainerStyle={{ padding: 14 }}><FuelPeriod ctx={{ openPerson: () => {} }} bal={bal} /></ScrollView></div>));
