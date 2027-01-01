import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import {
  cleanUpdateQueryParams,
  requestPersistentStorage,
  setSwRegistration,
} from './lib/pwa';
import App from './App.tsx';
import './index.css';

cleanUpdateQueryParams();
requestPersistentStorage().catch(() => {});

let lastForegroundCheckMs = 0;

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, reg) {
    setSwRegistration(reg);
    if (!reg || typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastForegroundCheckMs < 10 * 60 * 1000) return;
      lastForegroundCheckMs = now;
      reg.update().catch(() => {});
    });
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
