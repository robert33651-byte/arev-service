import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../arev-service/mobile/App.js';
import { AlertHost } from './shim/rn.js';
function Root() { return <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#c2d2ca' }}><App /><AlertHost /></div>; }
createRoot(document.getElementById('root')).render(<Root />);
