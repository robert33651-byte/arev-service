import React from 'react';
export const WebView = (p) => { window.__WV = p; return React.createElement('div', { 'data-rn': 'WebView' }, 'map'); };
export default WebView;
